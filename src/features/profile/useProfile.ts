import { useQuery } from '@tanstack/react-query'
import { useAuth } from '@/app/providers/AuthProvider'
import { getSupabase } from '@/services/supabase/client'

export const profileKeys = {
  all: ['profile'] as const,
  detail: (userId: string) => ['profile', userId] as const,
}

export function useProfile() {
  const { user } = useAuth()
  return useQuery({
    queryKey: profileKeys.detail(user?.id ?? 'anonymous'),
    enabled: !!user,
    queryFn: async () => {
      const { data, error } = await getSupabase()
        .from('profiles')
        .select('id, display_name, created_at')
        .eq('id', user!.id)
        .maybeSingle()
      if (error) throw error
      return data
    },
  })
}
