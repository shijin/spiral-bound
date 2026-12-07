import { z } from "zod";
import { FILE_MIME_TYPE } from "../../config/product";
import { PAGE_SPECS, type Project } from "../model/project";
import { ELEMENT_TYPES, MARKS, type Screenplay } from "../model/screenplay";
import { err, ok, type Result } from "../result";

export const CURRENT_FORMAT_VERSION = 1;

// Every object schema is "loose": fields we do not recognise are kept, not
// stripped. A file saved by a newer app version can then pass through this
// version without losing the newer data.

const id = z.uuid();
const timestamp = z.iso.datetime();
const sha256 = z.string().regex(/^[0-9a-f]{64}$/);

const appInfo = z.looseObject({ app: z.string(), appVersion: z.string() });

export const manifestSchema = z.looseObject({
  format: z.literal(FILE_MIME_TYPE),
  formatVersion: z.int().min(1),
  createdBy: appInfo,
  savedBy: appInfo,
  savedAt: timestamp,
  projectId: id,
  entries: z.record(z.string(), z.looseObject({ sha256, bytes: z.int().min(0) })),
});
export type Manifest = z.infer<typeof manifestSchema>;

export const projectSchema = z.looseObject({
  id,
  title: z.string(),
  createdAt: timestamp,
  updatedAt: timestamp,
  settings: z.looseObject({
    pageSpec: z.enum(PAGE_SPECS),
    sceneNumbers: z.enum(["off", "left", "both"]),
    showMoreContinued: z.boolean(),
  }),
});

const textRun = z.looseObject({
  text: z.string(),
  marks: z.array(z.enum(MARKS)).optional(),
});

const element = z.looseObject({
  id,
  type: z.enum(ELEMENT_TYPES),
  content: z.array(textRun),
  sceneNumber: z.string().nullable().optional(),
  dual: z.enum(["left", "right"]).optional(),
});

export const screenplaySchema = z.looseObject({
  titlePage: z.looseObject({
    title: z.string().optional(),
    credit: z.string().optional(),
    authors: z.array(z.string()),
    source: z.string().optional(),
    draftLabel: z.string().optional(),
    draftDate: z.string().optional(),
    contact: z.string().optional(),
    notes: z.string().optional(),
  }),
  elements: z.array(element),
});

export const REVISION_KINDS = [
  "auto",
  "save",
  "named",
  "restore",
  "pre-import",
  "pre-migration",
  "recovered",
] as const;

export const revisionIndexSchema = z.looseObject({
  revisions: z.array(
    z.looseObject({
      id,
      createdAt: timestamp,
      kind: z.enum(REVISION_KINDS),
      name: z.string().nullable(),
      parentId: id.nullable(),
      pageCount: z.int().min(0),
      sha256,
    }),
  ),
});
export type RevisionIndex = z.infer<typeof revisionIndexSchema>;

export type ValidationError = {
  readonly kind: "invalid";
  readonly entry: string;
  readonly issues: readonly string[];
};

function parseWith<T>(schema: z.ZodType<T>, entry: string, input: unknown): Result<T, ValidationError> {
  const parsed = schema.safeParse(input);
  if (parsed.success) return ok(parsed.data);
  return err({
    kind: "invalid",
    entry,
    issues: parsed.error.issues.map((issue) => `${issue.path.map(String).join(".")}: ${issue.message}`),
  });
}

// The declared return types (Project, Screenplay) double as a build-time check:
// if a schema drifts away from the model types, these lines stop compiling.
export function parseManifest(input: unknown): Result<Manifest, ValidationError> {
  return parseWith(manifestSchema, "manifest.json", input);
}

export function parseProject(input: unknown): Result<Project, ValidationError> {
  return parseWith(projectSchema, "project.json", input);
}

export function parseScreenplay(input: unknown): Result<Screenplay, ValidationError> {
  return parseWith(screenplaySchema, "screenplay.json", input);
}

export function parseRevisionIndex(input: unknown): Result<RevisionIndex, ValidationError> {
  return parseWith(revisionIndexSchema, "revisions/index.json", input);
}