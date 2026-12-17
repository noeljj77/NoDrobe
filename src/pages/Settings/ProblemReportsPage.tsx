import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Bug } from 'lucide-react'
import { toast } from 'sonner'
import { Button, EmptyState, ListGroup, ListRowStatic, PageHeader } from '@/components/common'
import { useDocumentTitle } from '@/hooks/useDocumentTitle'
import { getSupabase } from '@/services/supabase/client'
import { relativeTime } from '@/utils/relativeTime'

const KEY = ['problem-reports'] as const

/** What the app has noted going wrong on this account: so the owner can see exactly what was sent. */
export function ProblemReportsPage() {
  useDocumentTitle('Problem reports')
  const client = useQueryClient()
  const { data, isPending } = useQuery({
    queryKey: KEY,
    queryFn: async () => {
      const { data, error } = await getSupabase().from('problem_reports').select('id, created_at, area, message').order('created_at', { ascending: false }).limit(50)
      if (error) throw error
      return data
    },
  })
  const clear = useMutation({
    mutationFn: async () => {
      const { error } = await getSupabase().from('problem_reports').delete().not('id', 'is', null)
      if (error) throw error
    },
    onSuccess: () => {
      client.setQueryData(KEY, [])
      toast.success('Problem reports cleared')
    },
    onError: () => toast.error("Couldn't clear them. Try again."),
  })

  return (
    <>
      <PageHeader
        title="Problem reports"
        back="/settings"
        subtitle="When something goes wrong, NoDrobe notes where and the error's message so it can be fixed. Never photos or what's in your wardrobe."
      />
      <div className="px-5 pb-12 md:max-w-2xl lg:px-10">
        {isPending ? null : !data?.length ? (
          <EmptyState icon={<Bug />} title="Nothing has gone wrong" description="Problems appear here if any happen." />
        ) : (
          <>
            <ListGroup>
              {data.map((r) => (
                <ListRowStatic key={r.id} label={r.message} description={`${r.area} · ${relativeTime(r.created_at)}`} />
              ))}
            </ListGroup>
            <Button variant="secondary" fullWidth loading={clear.isPending} onClick={() => clear.mutate()}>
              Clear all
            </Button>
          </>
        )}
      </div>
    </>
  )
}
