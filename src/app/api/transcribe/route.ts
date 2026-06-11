import { NextResponse } from "next/server";
import OpenAI from "openai";
import { createClient } from "@/lib/supabase/server";

export const maxDuration = 60;

export async function POST(request: Request) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const form = await request.formData();
  const file = form.get("file");
  const auditId = form.get("auditId");
  if (!(file instanceof File) || typeof auditId !== "string") {
    return NextResponse.json({ error: "Missing audio file" }, { status: 400 });
  }

  // Persist the raw audio regardless of whether transcription succeeds.
  const ext = file.name.split(".").pop() || "m4a";
  const path = `${auditId}/${crypto.randomUUID()}.${ext}`;
  const { error: uploadError } = await supabase.storage
    .from("audit-audio")
    .upload(path, file, { contentType: file.type || "audio/mp4" });
  if (uploadError) {
    return NextResponse.json(
      { error: `Audio upload failed: ${uploadError.message}` },
      { status: 500 }
    );
  }

  await supabase
    .from("audit_notes")
    .update({ audio_path: path })
    .eq("audit_id", auditId);

  if (!process.env.OPENAI_API_KEY) {
    return NextResponse.json(
      {
        error:
          "Transcription isn't configured yet (missing OpenAI API key). Your audio was saved — please type a quick summary of your notes.",
      },
      { status: 503 }
    );
  }

  try {
    const openai = new OpenAI();
    const transcription = await openai.audio.transcriptions.create({
      file,
      model: "whisper-1",
    });
    return NextResponse.json({ transcript: transcription.text, audioPath: path });
  } catch (e) {
    console.error("Transcription failed", e);
    return NextResponse.json(
      {
        error:
          "Transcription failed. Your audio was saved — please type a quick summary of your notes.",
      },
      { status: 502 }
    );
  }
}
