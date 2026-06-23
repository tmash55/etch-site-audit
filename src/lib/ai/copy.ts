import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { z } from "zod";
import type { AuditFinding, AuditNote, AuditPhoto, Property } from "@/lib/types";
import { FINDING_KIND_LABELS, PHOTO_CATEGORY_LABELS } from "@/lib/types";

const ReportCopySchema = z.object({
  executive_summary: z
    .string()
    .describe("2-3 sentence summary of the property's overall state this month"),
  overall_condition: z.enum(["Excellent", "Good", "Fair", "Needs Attention"]),
  looks_good: z.object({
    heading: z.string(),
    body: z.string().describe("Positive observations, 2-4 sentences"),
  }),
  improvements: z.object({
    heading: z.string(),
    body: z.string().describe("Tactful improvement observations, 2-4 sentences"),
    action_items: z.array(z.string()).describe("Concrete recommended actions"),
  }),
  enhancements: z
    .object({
      heading: z.string(),
      body: z.string(),
      recommendations: z.array(
        z.object({
          title: z.string(),
          description: z.string(),
          benefit: z.string().describe("Benefit to the primary contact"),
        })
      ),
    })
    .nullable()
    .describe("Null when the PM noted no enhancement opportunities"),
  highlight_bullets: z
    .array(z.string())
    .describe("2-4 short bullets of what looks good, e.g. 'Clean lines from mowing'"),
  observation_bullets: z
    .array(z.string())
    .describe("2-4 short bullets of items needing attention, e.g. 'Early weed emergence in beds'"),
  recommended_next_step: z
    .string()
    .describe(
      "The single biggest opportunity, 2-3 persuasive sentences positioning the recommended work and its impact on the property"
    ),
  additional_opportunities: z
    .array(z.string())
    .describe("0-4 short bullets of other optional opportunities, e.g. 'Seasonal color'"),
  photo_captions: z.array(
    z.object({
      photo_id: z.string(),
      caption: z.string().describe("Concise caption, under 12 words"),
    })
  ),
  email_body: z
    .string()
    .describe(
      "Short friendly email to the property's primary contact introducing the attached report"
    ),
});

export type GeneratedCopy = z.infer<typeof ReportCopySchema>;

// Per-section schemas so a PM can regenerate one section at a time without
// disturbing the rest of their edits. Each reuses the matching field from the
// full report schema.
const SECTION_SCHEMAS = {
  executive_summary: z.object({
    executive_summary: ReportCopySchema.shape.executive_summary,
  }),
  looks_good: z.object({ looks_good: ReportCopySchema.shape.looks_good }),
  improvements: z.object({ improvements: ReportCopySchema.shape.improvements }),
  enhancements: z.object({ enhancements: ReportCopySchema.shape.enhancements }),
  email_body: z.object({ email_body: ReportCopySchema.shape.email_body }),
} as const;

export type RegenerableSection = keyof typeof SECTION_SCHEMAS;

const SECTION_LABELS: Record<RegenerableSection, string> = {
  executive_summary: "executive summary",
  looks_good: "what looks good",
  improvements: "opportunities for improvement (including the action items)",
  enhancements: "enhancement recommendations",
  email_body: "email to the primary contact",
};

/** Raised when every model we try is overloaded (HTTP 529) or erroring (5xx).
 *  The route turns this into a 503 so the client shows a "try again" message
 *  rather than a generic failure. */
export class AIBusyError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "AIBusyError";
  }
}

// Opus is the primary; on sustained overload/server errors we fall back to
// Sonnet, which draws from a separate capacity pool and still supports vision
// and structured outputs. Anthropic was returning 529 (overloaded) on all
// three SDK attempts, so the report generation 502'd — the fallback + extra
// retries keep it working through demand spikes.
const MODELS = ["claude-opus-4-8", "claude-sonnet-4-6"] as const;

const SYSTEM_PROMPT = `You write customer-facing monthly property audit reports for Etch Outdoor Living, a professional lawn and landscaping company. You convert a project manager's raw field notes, voice transcript, and photos into polished report copy.

Tone: professional, helpful, positive, never alarmist. Mix descriptive reporting with tactful, sales-oriented enhancement positioning.

Hard rules:
- Never invent work, observations, or issues that are not in the PM's notes or visible in the photos.
- Never promise pricing or completion dates. Use "recommend" language ("we recommend", "we suggest"), not absolute claims.
- Keep negative observations tactful and do not overstate issues.
- Keep copy concise — it must fit a 3-4 page report.
- Write captions grounded in what is actually visible in each photo.
- For enhancements, use next-step language such as "We can prepare an enhancement quote if you would like to move forward." Return null for enhancements only when there is truly nothing to suggest.
- The email body should be warm and brief (3-5 sentences), reference the property by name, mention the attached report, and sign off as the project manager.
- The bullet fields (highlight_bullets, observation_bullets, additional_opportunities) are terse fragments (3-7 words each), not sentences.
- recommended_next_step is the single strongest sales opportunity, framed around immediate visual impact and value to the property.
- When the PM has logged structured findings, treat them as the backbone of the report: issues belong in the improvements section and opportunities in enhancements. Reference findings faithfully and never add details beyond what each finding states.`;

type ReportInputs = {
  property: Property;
  note: AuditNote;
  photos: AuditPhoto[];
  findings?: AuditFinding[];
  pmName: string;
  auditMonthLabel: string;
  auditTitle?: string;
  template?: string;
};

/** Builds the user content (text + photo images) shared by full-report
 *  generation and single-section regeneration. */
function buildReportContent({
  property,
  note,
  photos,
  findings = [],
  pmName,
  auditMonthLabel,
  auditTitle,
  template,
}: ReportInputs): Anthropic.ContentBlockParam[] {
  const notesParts = [
    note.transcript ? `Voice note transcript:\n${note.transcript}` : null,
    note.raw_text ? `Typed notes:\n${note.raw_text}` : null,
  ].filter(Boolean);

  const findingsText = findings.length
    ? `\nStructured findings the PM logged this visit (ground the report in these — do not invent details beyond them):\n${findings
        .map(
          (f) =>
            `- [${FINDING_KIND_LABELS[f.kind]}] ${f.title}${
              f.detail ? `: ${f.detail}` : ""
            }`
        )
        .join("\n")}`
    : "";

  const content: Anthropic.ContentBlockParam[] = [
    {
      type: "text",
      text: `Property: ${property.name}
Address: ${property.address_line_1}, ${property.city}, ${property.state}
Owner contact: ${property.owner_contact_name}
Project manager: ${pmName}
Audit month: ${auditMonthLabel}
Audit type: ${auditTitle ? `Custom — "${auditTitle}"` : "Monthly site audit"}${
  template ? `\nReport template: ${template}` : ""
}
${
  property.owner_interests
    ? `\nWhat this contact cares about (use to tailor tone and enhancement recommendations, never quote directly): ${property.owner_interests}`
    : ""
}${
  property.opportunity_notes
    ? `\nOpportunities the PM is tracking for this property (prefer these when choosing enhancement recommendations, but only if supported by this visit's notes/photos): ${property.opportunity_notes}`
    : ""
}

${notesParts.join("\n\n")}
${findingsText}

The PM took ${photos.length} photos, listed below with their IDs and categories. Write a caption for every photo.`,
    },
  ];

  // Include up to 10 photos so captions and observations are grounded in
  // what's actually visible.
  for (const photo of photos.slice(0, 10)) {
    content.push({
      type: "text",
      text: `Photo ${photo.id} — category: ${PHOTO_CATEGORY_LABELS[photo.category]}${
        photo.caption ? `, PM note: ${photo.caption}` : ""
      }`,
    });
    content.push({
      type: "image",
      source: { type: "url", url: photo.storage_url },
    });
  }
  for (const photo of photos.slice(10)) {
    content.push({
      type: "text",
      text: `Photo ${photo.id} (not shown) — category: ${PHOTO_CATEGORY_LABELS[photo.category]}${
        photo.caption ? `, PM note: ${photo.caption}` : ""
      }`,
    });
  }

  return content;
}

/** Runs the model with structured output, falling back across MODELS on
 *  capacity errors and raising AIBusyError when every model is overloaded. */
async function parseWithFallback<T>(
  client: Anthropic,
  schema: z.ZodType<T>,
  content: Anthropic.ContentBlockParam[]
): Promise<T> {
  let lastBusyError: unknown;
  for (const model of MODELS) {
    try {
      const response = await client.messages.parse({
        model,
        max_tokens: 8192,
        thinking: { type: "adaptive" },
        system: SYSTEM_PROMPT,
        messages: [{ role: "user", content }],
        output_config: { format: zodOutputFormat(schema) },
      });

      if (!response.parsed_output) {
        throw new Error("Report copy generation returned no parsable output");
      }
      return response.parsed_output;
    } catch (e) {
      // Only fall back / report "busy" for capacity errors: 529 overloaded,
      // 5xx server errors, and 429 rate limits. Anything else (bad request,
      // auth, parsing) is a real bug — surface it immediately.
      if (
        e instanceof Anthropic.APIError &&
        typeof e.status === "number" &&
        (e.status >= 500 || e.status === 429)
      ) {
        lastBusyError = e;
        continue;
      }
      throw e;
    }
  }

  throw new AIBusyError(
    `All models overloaded after retries: ${
      lastBusyError instanceof Error ? lastBusyError.message : "unknown"
    }`
  );
}

export async function generateReportCopy(
  inputs: ReportInputs
): Promise<GeneratedCopy> {
  // maxRetries (default 2) covers transient 429/5xx/529 with exponential
  // backoff. Bumped to 4 so a brief overload spike doesn't exhaust retries.
  const client = new Anthropic({ maxRetries: 4 });
  const content = buildReportContent(inputs);
  return parseWithFallback(client, ReportCopySchema, content);
}

/** Rewrites a single report section from the same source material, so a PM can
 *  refresh just one part without losing edits elsewhere. Returns a partial copy
 *  object containing only the regenerated section. */
export async function regenerateReportSection(
  inputs: ReportInputs,
  section: RegenerableSection
): Promise<Partial<GeneratedCopy>> {
  const client = new Anthropic({ maxRetries: 4 });
  const content = buildReportContent(inputs);
  content.push({
    type: "text",
    text: `Now rewrite ONLY the "${SECTION_LABELS[section]}" section of the report. Keep the same tone and stay consistent with the rest of the report, but produce a fresh take grounded in the notes, findings, and photos above. Return just that section.`,
  });
  return parseWithFallback(
    client,
    SECTION_SCHEMAS[section] as z.ZodType<Partial<GeneratedCopy>>,
    content
  );
}
