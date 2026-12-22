/** One piece of a page the owner can change by clicking it: some words, a link, or a picture. */
export type EditItem = { id: number; tag: string; texts: string[]; href?: string; src?: string; alt?: string };

/** What the owner changed about one piece. Only the parts that changed are set. */
export type PageEdit = { id: number; texts?: string[]; href?: string; src?: string; alt?: string };
