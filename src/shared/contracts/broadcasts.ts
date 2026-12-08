import { z } from "zod";

export function broadcastText(message: { title: string; text: string }) {
  return message.title ? `${message.title}\n\n${message.text}` : message.text;
}
export const broadcastInput = z
  .strictObject({
    title: z.string().max(1024),
    text: z
      .string()
      .max(1024)
      .refine((value) => !!value.trim(), "Добавьте текст сообщения"),
    photoId: z.uuid().nullable(),
    productId: z.string().min(1).max(120).nullable(),
  })
  .refine((value) => broadcastText(value).length <= 1024, "Сообщение длиннее 1024 символов");
export type BroadcastInput = z.infer<typeof broadcastInput>;
export type BroadcastRow = {
  id: string;
  createdAt: number;
  title: string;
  delivered: number;
  total: number;
  active: boolean;
  deletable: boolean;
  deletionResult: string | null;
};
export type BroadcastState = {
  started?: string;
  total: number;
  botUrl: string | null;
  active: boolean;
  rows: BroadcastRow[];
};
