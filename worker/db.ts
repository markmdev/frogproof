export type Param = string | number | null;

export interface Db {
  first<T>(sql: string, ...params: Param[]): Promise<T | null>;
  run(sql: string, ...params: Param[]): Promise<void>;
}

type Statement = { first<T>(): Promise<T | null>; run(): Promise<unknown> };
type D1 = { prepare(sql: string): { bind(...params: Param[]): Statement } };

export const d1Db = (d1: D1): Db => ({
  first: <T>(sql: string, ...params: Param[]) => d1.prepare(sql).bind(...params).first<T>(),
  run: async (sql: string, ...params: Param[]) => {
    await d1.prepare(sql).bind(...params).run();
  },
});
