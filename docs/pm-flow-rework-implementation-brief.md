# Etch Site Audit PM Flow Rework Implementation Brief

## Purpose

Rework the existing Etch Site Audit app so it feels like a fast field tool for project managers instead of a property database with an audit button.

The product already has the right foundation:

- Auth and PM/admin roles
- Property list and property profiles
- CSV import
- Tags
- Property notes, contact notes, opportunity notes
- Visit timer
- Scheduled audit date
- Audit photo upload
- Voice transcription
- AI report copy generation
- PDF generation
- Report review/send flow
- Property activity feed
- Admin overview and reassignment

The next build pass should mostly reorganize the UI/flow and add a few schema fields so PMs can move through real-world situations quickly:

- At the office planning the day
- Pulling up to a property
- Walking a property
- Creating a new audit
- Finishing a walkthrough and generating a report
- Coming back later to edit notes, view photos, view reports, or check history

## Current App Context

Repo: `/Users/tylermaschoff/site-audit`

Useful files:

- `src/app/(app)/page.tsx` - PM dashboard
- `src/components/PropertyList.tsx` - grouped/filterable property list
- `src/app/(app)/properties/[id]/page.tsx` - current property detail page
- `src/app/(app)/properties/[id]/actions.ts` - `startAudit`
- `src/app/(app)/audits/new/page.tsx` - new audit picker
- `src/components/NewAuditPicker.tsx` - geolocation-aware property picker
- `src/app/(app)/audits/[id]/page.tsx` - audit capture route
- `src/components/audit/AuditCapture.tsx` - photo/notes/template/generate capture UI
- `src/app/(app)/audits/[id]/review/page.tsx` - review route
- `src/components/audit/ReviewEditor.tsx` - full report editor/review/send UI
- `src/components/VisitTracker.tsx` - property visit timer
- `src/components/PropertyMeta.tsx` - tags and property notes
- `src/components/OwnerNotes.tsx` - contact profile/opportunity notes
- `src/components/Reminders.tsx` - follow-ups
- `src/components/ActivityFeed.tsx` - merged activity timeline
- `src/lib/activity.ts` - activity query assembly
- `src/lib/types.ts` - app types
- `supabase/migrations/*.sql` - current schema

Current validation status:

- `npm run build` passes.
- `npm run lint` passes with warnings only.
- Existing mobile audit script timed out during login navigation and should be made more resilient before relying on it.

## Product Principles

1. The app should behave like a field tool, not a CRM.
2. On mobile, the next obvious action should always be visible.
3. Property profile details should be reachable, but they should not block starting or continuing work.
4. PMs should do minimum typing while on site.
5. Heavy editing should happen after the walkthrough, not during it.
6. The flow should preserve a paper trail automatically.
7. Admin screens can be denser and desktop-first. PM screens should be mobile-first.
8. Avoid adding a full estimating/CRM system in this pass. Support "quote opportunities" as structured findings/recommendations, not full estimating yet.

## Target Information Architecture

Use this top-level PM flow:

```txt
Dashboard
  - Continue active work
  - Upcoming / overdue audits
  - Ready to review / send
  - Property list
  - Follow-ups due

Property
  - Action hub
  - Tabs:
      Overview
      Notes
      Photos
      Reports
      Activity

New Audit
  - Pick property
  - Pick audit type
  - Start walk mode

Audit Walk Mode
  - Capture photos
  - Record voice / type notes
  - Quick photo categorization
  - Finish walkthrough

Pre-Report
  - Review captured material
  - Choose template
  - Generate report

Review
  - Client-facing preview first
  - Quick edits
  - Advanced editor if needed
  - Approve/send
```

## Main UX Problem To Fix

The current property page puts too much supporting information before the action:

```txt
Property title
Contact card
Cover photo picker
Schedule audit
Visit tracker
Tags
Property notes
Owner notes
Follow-ups
Current month audit card
Audit history
```

For a PM at a property, the primary action is buried. Rebuild this page around a top action hub:

```txt
Property title + address
Primary audit action
Quick actions
Compact tabs
Selected tab content
```

## Scenario Requirements

### Scenario 1: PM Is At The Office

The PM opens the dashboard before leaving or between properties.

They need to answer:

- What should I do next?
- Which audits are overdue or upcoming?
- Which audits are already started?
- Which reports are ready to review/send?
- Which follow-ups are due?
- Which properties are mine?

Dashboard should prioritize:

1. Active/unfinished audit, if any.
2. Ready-to-send reports.
3. Upcoming or overdue scheduled audits.
4. Follow-ups due.
5. Property list grouped by status.

Suggested dashboard sections:

- Header:
  - "Hi [first name]"
  - Current month
  - Small progress ring or sent/total
  - `New Audit` button

- "Next Up" section:
  - Show one to three most important items.
  - Priority order:
    1. Draft audit with photos/notes but no generated report
    2. Generated/pending report
    3. Approved report not sent
    4. Overdue scheduled audit
    5. Due follow-up

- "Upcoming" section:
  - Scheduled audits from `properties.next_audit_on`
  - Sort overdue first, then soonest
  - Each row should deep link to the property action hub

- "This Month" property list:
  - Existing `PropertyList` can remain, but the row click should land on the new action hub.
  - Keep status groups: In Progress, Ready to Send, To Do, Sent.
  - Keep search, status filters, and tag filters.

Implementation notes:

- Modify `src/app/(app)/page.tsx`.
- Keep existing data fetches where possible.
- Add follow-up query from `property_reminders` for due/open items.
- Consider adding `PropertyList` props for a more action-oriented row treatment if needed.
- Keep admin-style six-month trend hidden on mobile or move it lower. PMs need immediate work first.

Acceptance criteria:

- On mobile, the first viewport shows progress plus a clear next action.
- A PM can reach an in-progress audit in one tap from the dashboard.
- A PM can reach an overdue/upcoming property in one tap from the dashboard.
- Property search/filter still works.

### Scenario 2: PM Pulls Up To A Property

The PM taps a property from the dashboard, search, or geolocation suggestion.

They need:

- Confirm they are on the right property.
- Start or continue the audit immediately.
- Start a visit timer if needed.
- Get directions/call/email quickly.
- See warnings/follow-ups before walking.

Replace the current property page layout with:

```txt
Back link

Property header
  Property name
  Address
  Status badge for this month

Primary action card
  If no current month audit: Start Audit
  If draft: Continue Walkthrough
  If generated/pending: Review Report
  If approved: Send Report
  If sent: View Report

Quick actions row
  Directions
  Call
  Email
  Start/End Visit
  Activity

Context strip
  Tags
  Next scheduled audit
  Open follow-ups

Tabs
  Overview | Notes | Photos | Reports | Activity
```

Property page tab details:

- Overview:
  - Primary contact summary
  - Current month audit status
  - Schedule next audit
  - Cover photo picker
  - Last report
  - Recent visit summary

- Notes:
  - Tags
  - Property notes
  - Contact profile
  - Opportunity notes
  - Follow-ups
  - Add note/follow-up quickly

- Photos:
  - Recent audit photos across this property
  - Filter by audit month/category if easy
  - Use existing `PhotoLightbox`
  - Show date and category
  - Later: map/geotag view

- Reports:
  - Current report, if any
  - Audit history
  - PDF links
  - Status and sent date

- Activity:
  - Existing `ActivityFeed`

Implementation notes:

- Modify `src/app/(app)/properties/[id]/page.tsx`.
- Create small components instead of making the page larger:
  - `src/components/property/PropertyActionHub.tsx`
  - `src/components/property/PropertyTabs.tsx`
  - `src/components/property/PropertyOverviewPanel.tsx`
  - `src/components/property/PropertyNotesPanel.tsx`
  - `src/components/property/PropertyPhotosPanel.tsx`
  - `src/components/property/PropertyReportsPanel.tsx`
- Reuse these existing components inside tabs:
  - `VisitTracker`
  - `PropertyMeta`
  - `OwnerNotes`
  - `Reminders`
  - `CoverPhotoPicker`
  - `ScheduleAudit`
  - `ActivityFeed`
- Use client-side tab state. Do not make separate routes unless needed.
- Use URL hash or query param for tabs only if helpful, for example `/properties/[id]?tab=reports`.

Primary audit action logic:

```ts
if (!currentAudit) label = "Start Audit";
else if (currentAudit.status === "draft") label = "Continue Walkthrough";
else if (currentAudit.status === "generated" || currentAudit.status === "pending_approval") label = "Review Report";
else if (currentAudit.status === "approved") label = "Send Report";
else if (currentAudit.status === "sent") label = "View Report";
```

Suggested routes:

```txt
Start Audit -> server action -> /audits/[id]
Continue Walkthrough -> /audits/[id]
Review Report -> /audits/[id]/review
Send Report -> /audits/[id]/review
View Report -> latest report PDF if available, otherwise /audits/[id]/review
```

Acceptance criteria:

- On mobile, the audit action appears in the first viewport.
- Contact and notes are still available, but no longer block the workflow.
- Existing property edit route still works.
- Existing activity route may remain, but Activity tab should cover the common case.

### Scenario 3: PM Needs To Create A New Audit

Current flow uses `/audits/new` plus `NewAuditPicker`. Keep this, but add audit type selection.

Audit types:

- Monthly Audit
- Custom Audit

For MVP:

- Monthly Audit:
  - Uses current month.
  - One audit per property/month.
  - Default title: `[Month] Site Audit`

- Custom Audit:
  - Requires custom title.
  - Should not be blocked by the monthly unique constraint.
  - Examples:
    - "Irrigation check"
    - "Storm damage walkthrough"
    - "Mulch opportunity review"
    - "Client request follow-up"

Important schema issue:

The current `audits` table has `unique (property_id, audit_month)`. That works for monthly audits only. To support custom audits, adjust uniqueness so multiple custom audits can exist in the same month.

Recommended schema:

```sql
create type audit_type as enum ('monthly', 'custom');

alter table public.audits
  add column audit_type audit_type not null default 'monthly',
  add column title text,
  add column finished_walkthrough_at timestamptz;

-- Replace the current full unique constraint with a partial unique index:
-- one monthly audit per property per month, unlimited custom audits.
alter table public.audits
  drop constraint if exists audits_property_id_audit_month_key;

create unique index audits_one_monthly_per_property_month_idx
  on public.audits (property_id, audit_month)
  where audit_type = 'monthly';
```

Update types:

- `src/lib/types.ts`
  - Add `AuditType = "monthly" | "custom"`
  - Add `audit_type`, `title`, `finished_walkthrough_at` to `Audit`

Update start action:

- `src/app/(app)/properties/[id]/actions.ts`
  - Accept `auditType`
  - Accept `title`
  - Reuse existing audit only when `auditType === "monthly"`
  - For custom audit, always create a new row

Update UI:

- Property action hub:
  - Primary one-tap button can start monthly audit.
  - Add secondary `Custom Audit` option in a small sheet/menu.

- `/audits/new`:
  - Keep location match.
  - If matched, show a compact audit type picker before creating.
  - If custom is selected, show title input.

Acceptance criteria:

- Monthly audit behavior remains unchanged.
- PM can create more than one custom audit for the same property/month.
- Existing reports/history show custom title when present.

### Scenario 4: PM Is In The Middle Of An Audit

Current `AuditCapture` works but reads like a long form. Turn it into Walk Mode.

Walk Mode should answer:

- Am I recording the right property?
- How long have I been here?
- How many photos did I capture?
- Did I capture notes?
- What do I do next?

Target layout:

```txt
Top
  Back to property
  Property name
  Audit title/month
  Timer/started time
  Status chips: photos, notes, categories

Main
  Recent photos grid/list
  Inline quick categorization
  Transcript/notes collapsed below photos

Sticky bottom capture rail
  Camera
  Multi-upload
  Voice
  Note
  Finish
```

Important mobile behavior:

- Sticky/fixed bottom bar must account for iOS safe area.
- Do not make users scroll to find "Take Photo" or "Finish".
- Photo capture should be one tap.
- Multi-upload should remain available.

Suggested components:

- `src/components/audit/AuditWalkMode.tsx`
- `src/components/audit/AuditCaptureRail.tsx`
- `src/components/audit/AuditPhotoGrid.tsx`
- `src/components/audit/AuditNotesPanel.tsx`
- `src/components/audit/AuditReadinessBar.tsx`

It is fine to refactor `AuditCapture.tsx` into smaller pieces or keep the same component name and extract pieces gradually.

Photo capture requirements:

- Keep existing file upload/compression path.
- When a photo is inserted, capture location if browser permission is available:
  - `latitude`
  - `longitude`
  - `taken_at`
- If location permission is denied, photo upload still works.
- Default category can remain `other`, but the UI should immediately encourage categorization.

Recommended photo card UI:

```txt
Photo thumbnail
Category segmented chips:
  Good | Issue | Opportunity | Other
Caption optional
Rotate/delete in overflow or small icon buttons
```

Map/geotag future:

- The schema already has `latitude` and `longitude` on `audit_photos`.
- Fill these fields now when possible.
- Do not build a full map in this pass unless there is time.

Voice notes:

- Reuse `VoiceRecorder`.
- Make the voice action prominent in the bottom capture rail.
- If continuous recording while taking photos is difficult in iOS Safari, do not force it.
- Recommended MVP behavior:
  - PM can start/stop recording from the rail.
  - Transcript appends to audit notes.
  - PM can still take/upload photos while transcript exists.

Visit timer:

- Current `VisitTracker` is property-level and separate from audit.
- For this pass, show a timer in Walk Mode based on `audit.started_at`.
- Optional: if a property visit is active, show that timer instead.
- Do not block audit flow on visit logging.

Finish behavior:

- Replace sticky `Generate Report` in capture mode with `Finish Walkthrough`.
- On finish:
  - Save notes.
  - Set `audits.finished_walkthrough_at`.
  - Navigate to `/audits/[id]/prepare`.

Acceptance criteria:

- PM can take/upload photos without scrolling.
- PM can record or type notes without leaving audit.
- PM can finish the walkthrough from the bottom rail.
- Generate report is moved out of the active walking screen.

### Scenario 5: PM Finished Walkthrough And Needs A Report

Add a pre-report step between capture and review.

Route:

```txt
/audits/[id]/prepare
```

Purpose:

- Confirm captured content.
- Choose report template.
- Confirm photo categories.
- Show transcript/notes.
- Generate report.

Target layout:

```txt
Header
  Property name
  Audit title/month
  Walkthrough complete time

Readiness
  Photos captured
  Notes captured
  Categorized photos
  Enhancement opportunities

Photo groups
  Looks Good
  Needs Improvement
  Enhancement
  Other

Notes
  Transcript
  Typed notes

Template
  Standard
  Quarterly
  Minimal

Primary CTA
  Generate Report
```

Implementation notes:

- Reuse existing report generation endpoint:
  - `src/app/api/audits/[auditId]/generate-copy/route.ts`
- Reuse template update logic from `AuditCapture`.
- The existing `AuditCapture` generate validation should move here:
  - At least one photo
  - Notes/transcript required
- After generation, route to `/audits/[id]/review`.

Suggested new files:

- `src/app/(app)/audits/[id]/prepare/page.tsx`
- `src/components/audit/PrepareReport.tsx`

Acceptance criteria:

- PM cannot accidentally generate with no photos or no notes.
- PM can switch report template after the walk.
- PM can see grouped photos before AI generation.
- PM can return to Walk Mode to add more photos/notes.

### Scenario 6: PM Reviews And Sends

Current `ReviewEditor` is a full editor. Keep the power, but make the default view simpler.

Default review should be:

```txt
Report ready
Recipient
Overall condition
Summary
Photo sections
Enhancement recommendations
Email body

Buttons:
  Preview PDF
  Quick Edit
  Advanced Edit
  Approve & Send
```

Simple review mode:

- Show generated content in read-friendly blocks first.
- Let PM quick-edit:
  - Executive summary
  - Overall condition
  - Email body
  - Photo captions
- Keep "Advanced Edit" collapsed for:
  - Looks Good heading/body
  - Improvements heading/body/action items
  - Enhancements details
  - Photo reordering

Implementation notes:

- Modify `src/components/audit/ReviewEditor.tsx`.
- Consider splitting into:
  - `ReviewSummary.tsx`
  - `QuickEditPanel.tsx`
  - `AdvancedReportEditor.tsx`
  - `ReviewActionBar.tsx`
- Preserve existing save, preview, regenerate, approve/send functions.
- Keep existing bottom fixed bar, but simplify visible actions:
  - Primary: `Approve & Send`
  - Secondary icon buttons: save, regenerate, preview

Acceptance criteria:

- PM can approve/send without reading through a giant form.
- PM can still edit every existing field if needed.
- PDF preview still works.
- Stubbed email behavior remains clear until real email provider is connected.

## Structured Findings And Quote Opportunities

This is the highest-value product enhancement after flow cleanup.

Today, recommendations exist only after AI generation. Add a lightweight findings layer that can be created during or after the walk.

Finding types:

- Positive
- Issue
- Opportunity
- Follow-up
- Safety
- General

Suggested schema:

```sql
create table public.audit_findings (
  id uuid primary key default gen_random_uuid(),
  audit_id uuid not null references public.audits(id) on delete cascade,
  property_id uuid not null references public.properties(id) on delete cascade,
  created_by_user_id uuid references public.users(id) on delete set null,
  finding_type text not null check (
    finding_type in ('positive', 'issue', 'opportunity', 'follow_up', 'safety', 'general')
  ),
  area text check (
    area is null or area in ('turf', 'beds', 'trees', 'irrigation', 'hardscape', 'drainage', 'snow', 'other')
  ),
  title text,
  notes text not null,
  priority text not null default 'medium' check (priority in ('low', 'medium', 'high')),
  client_visible boolean not null default true,
  due_on date,
  status text not null default 'open' check (status in ('open', 'resolved', 'dismissed', 'converted_to_quote')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.audit_finding_photos (
  finding_id uuid not null references public.audit_findings(id) on delete cascade,
  photo_id uuid not null references public.audit_photos(id) on delete cascade,
  primary key (finding_id, photo_id)
);
```

RLS:

- Mirror audit access:
  - User can access finding if `public.owns_audit(audit_id)`.
- For `audit_finding_photos`, access through finding/audit.

How to use findings in the UI:

- In Walk Mode:
  - Optional `Add finding` button.
  - User selects type/area/priority.
  - Can attach selected photo.

- In Prepare Report:
  - Show findings grouped by type.
  - Let PM hide/show client-visible items.

- In AI generation:
  - Include findings as structured input along with notes/photos.
  - Opportunities can continue to populate `recommendations`.

Why this matters:

- Reports become more consistent.
- Admin can track issue/opportunity patterns.
- Future quote workflow can start from an opportunity finding.

Do this in the same pass only if flow work is under control. If time is tight, add only audit type/custom title and defer findings.

## Notes And Follow-Ups Model

Current state:

- `properties.notes`
- `properties.owner_interests`
- `properties.opportunity_notes`
- `property_reminders`
- `audit_notes`

This works, but the UX should present it as one notes/follow-up system.

For this pass, do not have to rebuild schema. UI can combine existing data under the Notes tab.

Recommended future schema:

```sql
create table public.property_notes (
  id uuid primary key default gen_random_uuid(),
  property_id uuid not null references public.properties(id) on delete cascade,
  created_by_user_id uuid references public.users(id) on delete set null,
  linked_audit_id uuid references public.audits(id) on delete set null,
  note_type text not null check (
    note_type in ('property', 'contact', 'opportunity', 'follow_up', 'internal', 'audit')
  ),
  body text not null,
  due_on date,
  completed_at timestamptz,
  pinned boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
```

UI behavior now:

- Notes tab should group:
  - Pinned property notes
  - Contact profile
  - Opportunity notes
  - Open follow-ups
  - Completed follow-ups
- Add a small "Add Note" affordance with type:
  - Property note
  - Contact note
  - Opportunity
  - Follow-up

If implementing the unified `property_notes` table now:

- Keep old columns for compatibility.
- Do not remove old fields in the same pass.
- Migrate visible values into initial property notes only if safe.

## Admin Flow Adjustments

Admin is mostly okay as desktop-first, but add these improvements if time allows:

1. Review queue:
   - Generated/pending reports across all PMs.
   - Link straight to review.

2. Overdue audit list:
   - Properties with `next_audit_on < today` and no sent report this month.

3. PM workload:
   - Current by-PM table is good.
   - Add open follow-ups count per PM if easy.

4. Recommendation/opportunity pipeline:
   - Existing `recommendations` and pipeline page should remain.
   - Future: connect opportunities back to `audit_findings`.

Files:

- `src/app/admin/page.tsx`
- `src/components/admin/AdminDashboard.tsx`
- `src/components/admin/PipelineBoard.tsx`
- `src/components/admin/PropertiesDataTable.tsx`

Acceptance criteria:

- Admin can see which PMs are behind.
- Admin can jump to reports needing review.
- Admin can reassign properties as before.

## Security And Multi-Company Readiness

Current app appears built for one trusted Etch organization. If this will become software for small-to-medium companies, add organization scoping before onboarding external customers.

Current concerns:

- `property_visits` and `property_reminders` policies are broad:
  - `using (true) with check (true)`
- Storage policies allow broad authenticated read/write/delete across audit buckets.
- Core tables do not have `organization_id`.

If Etch-only for now:

- Acceptable for MVP, but document this as technical debt.

If SaaS/productizing:

Add:

- `organizations`
- `organization_members`
- `organization_id` on:
  - users or membership table
  - properties
  - audits
  - audit_photos via audit/property access
  - reports
  - recommendations/findings
  - notes/reminders/visits

Minimum immediate RLS improvement:

- Change `property_visits` and `property_reminders` to use `public.can_access_property(property_id)`.
- Tighten storage policies by path convention, for example:
  - `audit-photos/{audit_id}/{file}`
  - Allow only users who own/can access that audit.

Do not do broad RLS changes blindly against production without testing with PM/admin users.

## Suggested Implementation Order

### Phase 1 - Property Action Hub And Tabs

Goal: Fix the biggest UX pain without risky schema changes.

Tasks:

1. Create property tab components.
2. Move current property widgets into tabs.
3. Put audit action at top.
4. Keep quick contact actions near top.
5. Keep edit/property activity access.
6. Preserve all existing functionality.

Files:

- `src/app/(app)/properties/[id]/page.tsx`
- New `src/components/property/*`

Verify:

- Open property on mobile.
- Primary action is visible immediately.
- Tags/notes/follow-ups/reports/activity still work.

### Phase 2 - Audit Type And Custom Audit Support

Goal: Support monthly and custom audits correctly.

Tasks:

1. Add migration for `audit_type`, `title`, `finished_walkthrough_at`.
2. Replace monthly unique constraint with partial unique index.
3. Update `src/lib/types.ts`.
4. Update `startAudit`.
5. Update `/audits/new` and property action hub to pass type/title.
6. Show custom title in audit/review/history.

Files:

- `supabase/migrations/0009_audit_types.sql` or next migration naming convention
- `src/lib/types.ts`
- `src/app/(app)/properties/[id]/actions.ts`
- `src/components/NewAuditPicker.tsx`
- `src/app/(app)/audits/new/page.tsx`
- Property reports/history components

Verify:

- Starting monthly audit reuses existing monthly audit.
- Starting custom audit creates a new audit.
- Multiple custom audits can exist for the same property/month.

### Phase 3 - Walk Mode Refactor

Goal: Make active auditing fast on mobile.

Tasks:

1. Split `AuditCapture` into subcomponents or rewrite as Walk Mode.
2. Add sticky bottom capture rail.
3. Move Generate Report out of this screen.
4. Add Finish Walkthrough action.
5. Capture photo geolocation when available.
6. Keep current compression/storage/insert behavior.
7. Keep voice recorder and typed notes.

Files:

- `src/components/audit/AuditCapture.tsx`
- New optional:
  - `src/components/audit/AuditCaptureRail.tsx`
  - `src/components/audit/AuditPhotoGrid.tsx`
  - `src/components/audit/AuditNotesPanel.tsx`

Verify:

- Camera/photo actions are visible without scrolling.
- Upload and delete still work.
- Category updates persist.
- Voice transcription still appends.
- Finish routes to prepare page.

### Phase 4 - Pre-Report Page

Goal: Separate walking from report generation.

Tasks:

1. Add `/audits/[id]/prepare`.
2. Fetch audit, property, photos, note.
3. Display readiness summary.
4. Group photos by category.
5. Let PM choose template.
6. Generate report via existing endpoint.
7. Route to review.

Files:

- `src/app/(app)/audits/[id]/prepare/page.tsx`
- `src/components/audit/PrepareReport.tsx`
- Possibly shared template picker component

Verify:

- Report generation requires photos and notes.
- Template changes persist to audit.
- Back to Walk Mode works.

### Phase 5 - Simplified Review

Goal: Make review/send faster while preserving full editing.

Tasks:

1. Rework `ReviewEditor` into read-first layout.
2. Show simple generated sections first.
3. Add Quick Edit affordances.
4. Move full section editing into Advanced Edit.
5. Preserve save/regenerate/preview/send logic.

Files:

- `src/components/audit/ReviewEditor.tsx`
- Optional new subcomponents under `src/components/audit/`

Verify:

- Preview PDF still works.
- Save draft still works.
- Regenerate still works.
- Approve/send still logs email event and marks report sent.

### Phase 6 - Findings Layer

Goal: Turn audits into structured issues/opportunities.

Tasks:

1. Add `audit_findings` and `audit_finding_photos`.
2. Add RLS policies.
3. Add finding UI in Walk Mode or Prepare page.
4. Include findings in AI generation input.
5. Create recommendations from opportunity findings.

Files:

- New migration
- `src/lib/types.ts`
- `src/lib/ai/copy.ts`
- `src/app/api/audits/[auditId]/generate-copy/route.ts`
- Audit components

Verify:

- Findings persist.
- Findings are scoped to audits/property.
- AI report references findings without inventing details.

## Visual And Interaction Guidelines

Mobile PM UI:

- Use large tap targets.
- Keep primary action in the first viewport.
- Keep sticky bottom bars above the iOS home indicator.
- Use icon buttons for common actions when obvious:
  - camera
  - photo library
  - mic
  - note
  - finish/check
  - preview
  - save
- Use text buttons for consequential actions:
  - Start Audit
  - Finish Walkthrough
  - Generate Report
  - Approve & Send
- Avoid nested cards.
- Avoid making every section a decorative card.
- Prefer full-width bands, bordered rows, tabs, and compact panels.
- Property and audit screens should feel quiet and operational.

Desktop admin UI:

- Dense tables are fine.
- Keep admin dashboard analytical.
- Preserve TanStack table behavior.

## Data/AI Guidelines

The AI report generator should receive:

- Property name/address
- Owner profile/interests
- Opportunity notes
- Audit type/title/template
- Raw notes
- Transcript
- Photo categories/captions
- Findings, when added

AI guardrails:

- Do not invent observed conditions.
- Do not promise pricing.
- Do not promise dates.
- Use "recommend" language.
- Keep negative observations tactful.
- Keep report copy concise.
- Enhancement recommendations should be grounded in PM notes/photos/findings.

When custom audit type is used:

- Report title should use `audits.title`.
- AI should understand it may not be a monthly report.
- Email subject should use custom title.

## Activity Feed Updates

Existing `src/lib/activity.ts` already merges:

- Emails
- Reports
- Audits
- Photos
- Notes
- Property updates

Add entries for:

- Walkthrough finished (`audits.finished_walkthrough_at`)
- Custom audit started with title
- Findings created/updated, if findings are added
- Follow-up completed, if easy

Acceptance criteria:

- Property Activity tab tells the full story.
- Admin Team Activity still works.

## Testing And Verification

Run after each phase:

```bash
npm run lint
npm run build
```

Fix the mobile audit script before using it as a gate:

- File: `scripts/mobile-audit.mjs`
- Current issue: login waits for navigation and can time out.
- Recommended fix:
  - Submit login.
  - Wait for URL not containing `/login`, or wait for dashboard text like "reports sent".
  - Do not rely only on `waitForNavigation`.

Then run:

```bash
node scripts/mobile-audit.mjs http://localhost:3000
```

Manual QA checklist:

- Login as PM.
- Dashboard shows next action in first viewport.
- Open a property.
- Start monthly audit.
- Add photos.
- Categorize photos.
- Add typed notes.
- Record voice note if API key is available.
- Finish walkthrough.
- Prepare page groups photos and lets template be selected.
- Generate report.
- Review page opens.
- Preview PDF.
- Approve/send.
- Property reports/history show final PDF.
- Activity tab shows the audit trail.
- Login as admin.
- Admin dashboard still loads.
- Reassignment still works.

Mobile viewport QA:

- iPhone width around 390px.
- No horizontal overflow.
- Fixed bars do not cover inputs/buttons.
- Long property names do not overflow.
- Buttons do not wrap awkwardly.
- Report review remains usable at the bottom of the page.

## Definition Of Done

This rework is done when:

- A PM can open the app at the office and immediately see what to do next.
- A PM can open a property and start/continue/review the audit from the first viewport.
- Active audit capture is camera/voice-first, not form-first.
- Report generation happens after the walkthrough in a clear prepare step.
- Review/send is faster and less intimidating.
- Existing admin functionality still works.
- Existing PDF/report functionality still works.
- Build and lint pass.
- Mobile QA has been run or manually verified.

## Do Not Build In This Pass

Avoid these unless explicitly requested:

- Full estimating engine
- Route optimization
- Native mobile app
- Full map/photo geospatial UI
- HubSpot/Aspire writeback
- Real email sending provider setup
- Multi-tenant SaaS conversion, unless this is going beyond Etch-only MVP

Build the PM audit/reporting flow first. That is the product wedge.
