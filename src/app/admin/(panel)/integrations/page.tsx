import { redirect } from 'next/navigation'

// short address for the login and SMS keys, which live under store settings
export default function Integrations() {
  redirect('/admin/settings/integrations')
}
