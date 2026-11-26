import Ajv2020 from "ajv/dist/2020";
import addFormats from "ajv-formats";
import coreSchema from "@/ncp/ncp-core-schema.json";
import branchingSchema from "@/ncp/inkfork-branching-0.1.0.schema.json";
import { STYLES, type Story } from "./types";

export const NAMESPACE = "inkfork-branching:";

/**
 * Export a story as a Narrative Context Protocol 3.0.0-rc.1 Core document.
 *
 * Core carries the story identity, provenance and one Storytelling Moment per
 * source beat and per written node. Branching is not part of Core, and the
 * protocol's own `ncp-interactive:` namespace is reserved without a schema,
 * so the graph travels in this app's own declared extension payload.
 */
export function toNcp(story: Story) {
  const bible = story.bible!;
  const nodes = Object.values(story.nodes).sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  const sourceRef = story.source.url
    ? [{ system: "web", value: story.source.url, uri: story.source.url, entity_type: "source-text" }]
    : [];

  return {
    ncp_version: "3.0.0-rc.1" as const,
    document: {
      id: `ncp_document_${story.id}`,
      created_at: story.createdAt,
      updated_at: story.updatedAt,
      authorship: [{ id: "inkfork", name: "Inkfork", role: "adapter" }],
      provenance: [
        {
          at: story.createdAt,
          action: story.source.url ? "source-text-retrieved" : "source-text-supplied",
          actor_id: "inkfork",
          ...(story.source.url
            ? { source: { system: "web", value: story.source.url, uri: story.source.url } }
            : {}),
        },
        { at: story.createdAt, action: "adapted-to-branching-narrative", actor_id: "inkfork" },
      ],
    },
    story: {
      id: `story_${story.id}`,
      title: story.title,
      logline: story.logline,
      ...(sourceRef.length ? { external_references: sourceRef } : {}),
    },
    profiles: [],
    extensions: [{ namespace: NAMESPACE, version: "0.1.0", schema: "urn:inkfork:branching:0.1.0" }],
    storytelling_moments: [
      ...bible.beats.map((b) => ({
        id: `moment_${b.id}`,
        summary: b.summary,
        references: sourceRef,
      })),
      ...nodes.map((n) => ({
        id: `moment_${n.id}`,
        summary: n.summary,
        references: [{ system: "inkfork-branching", value: n.id, entity_type: "node" }],
      })),
    ],
    contributions: [],
    attestations: [],
    payloads: {
      [NAMESPACE]: {
        root: story.rootId!,
        setting: bible.setting,
        tone: bible.tone,
        art_style: STYLES[story.style].prompt,
        players: bible.players,
        source_beats: bible.beats.map((b) => `moment_${b.id}`),
        nodes: nodes.map((n) => ({
          id: n.id,
          moment_id: `moment_${n.id}`,
          parent: n.parentId,
          origin: n.beat !== null ? "source" : "divergent",
          source_beat: n.beat !== null ? `moment_${bible.beats[n.beat].id}` : null,
          text: n.text,
          image_prompt: n.imagePrompt,
          ending: n.ending,
          choices: n.choices.map((c) => ({
            id: c.id,
            label: c.label,
            follows: c.kind === "canon" ? "source" : "divergent",
            leads_to: c.childId ?? null,
          })),
        })),
      },
    },
  };
}

/** Structural validation only: Core schema, then the extension payload schema. */
export function validateNcp(doc: ReturnType<typeof toNcp>): string[] {
  const ajv = new Ajv2020({ allErrors: true, strict: false });
  addFormats(ajv);
  const errors: string[] = [];
  const core = ajv.compile(coreSchema);
  if (!core(doc)) errors.push(...(core.errors ?? []).map((e) => `core${e.instancePath} ${e.message}`));
  const ext = ajv.compile(branchingSchema);
  if (!ext(doc.payloads[NAMESPACE])) {
    errors.push(...(ext.errors ?? []).map((e) => `${NAMESPACE}${e.instancePath} ${e.message}`));
  }
  return errors;
}
