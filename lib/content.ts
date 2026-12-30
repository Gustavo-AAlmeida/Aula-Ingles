import { z } from "zod";
import lesson from "../public/aula-01.json";

const line = (n: number) => z.string().trim().min(1).max(n);
const base = z.object({
  title: line(40),
  subtitle: line(95),
  tip: line(500),
  prompt: line(180),
});
const pairs = base.extend({
  pairs: z
    .array(z.tuple([line(28), line(40)]))
    .min(1)
    .max(4),
  note: line(150),
  sounds: z.array(line(90)).optional(),
});
export const liveSchema = z.object({
  key: z.string().max(100),
  chat: z.string().max(600),
  x: z.number().min(0).max(1),
  y: z.number().min(0).max(1),
  area: z.enum(["screen", "chat", "page", "none"]),
  answers: z.array(z.string().max(500)).max(30),
  step: z.int().min(0).max(30),
  draft: z.string().max(180),
  done: z.boolean(),
});
export type Live = z.infer<typeof liveSchema>;
export const schema = z.object({
  guide: z.literal("aula-01").optional(),
  summary: line(250).optional(),
  level: line(12).optional(),
  title: line(50),
  lesson: line(18),
  slides: z
    .array(
      z.discriminatedUnion("type", [
        base.extend({
          type: z.literal("cover"),
          title: line(12),
          subtitle: line(44),
          speech: line(80),
        }),
        pairs.extend({ type: z.literal("lesson") }),
        pairs.extend({ type: z.literal("finish") }),
        base.extend({
          type: z.literal("quiz"),
          questions: z
            .array(
              z.object({
                task: line(190),
                options: z.array(line(45)).optional(),
                blocks: z.array(line(45)).optional(),
                blank: line(120).optional(),
                answers: z.array(line(140)).min(1),
                more: z.array(line(160)).min(3),
                why: line(200),
                listen: line(80).optional(),
              }),
            )
            .min(1)
            .max(30),
          exam: z.boolean(),
        }),
      ]),
    )
    .min(1)
    .max(80),
});
export type Lesson = z.infer<typeof schema>;
export type Slide = Lesson["slides"][number];
export const original = schema.parse(lesson);
export const documentSchema = z.object({
  pdf: z
    .string()
    .max(4000000)
    .regex(/^data:application\/pdf;base64,JVBERi0[A-Za-z0-9+/=]+$/),
  title: line(50),
  pages: z.number().int().min(1).max(100),
});
export type Deck = Lesson | z.infer<typeof documentSchema>;
export const lengthOf = (d: Deck) => ("pdf" in d ? d.pages : d.slides.length);
export type Message = {
  name: string;
  text: string;
  at: number;
  id: string;
  author: string;
  teacher: boolean;
};
export type Session = { id: string; secret?: string };
export type State = { version: string; index: number; total: number };
export type Snapshot = State & {
  online: number;
  messages: Message[];
  deck?: Deck;
};
