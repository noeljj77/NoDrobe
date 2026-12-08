import { useQuery } from '@tanstack/react-query'
import { getSupabase } from '@/services/supabase/client'

/** Number of saved outfits (a head-only count query; no rows transferred). */
export function useOutfitCount() {
  return useQuery({
    queryKey: ['outfits', 'count'],
    queryFn: async () => {
      const { count, error } = await getSupabase().from('outfits').select('id', { count: 'exact', head: true })
      if (error) throw new Error(error.message)
      return count ?? 0
    },
  })
}
