/** The server returns at most this many rows per request (max_rows). */
const PAGE = 1000

type Page<T> = PromiseLike<{ data: T[] | null; error: { message: string } | null }>

/** Every row of a query, however many pages it takes. The query must have a complete order, or rows could repeat. */
export async function allRows<T>(query: (from: number, to: number) => Page<T>, failure: string): Promise<T[]> {
  const rows: T[] = []
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await query(from, from + PAGE - 1)
    if (error) throw new Error(`${failure}: ${error.message}`)
    rows.push(...(data ?? []))
    if (!data || data.length < PAGE) return rows
  }
}
