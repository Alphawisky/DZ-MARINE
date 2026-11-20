import { AdminPageHeader } from '@/components/admin/AdminUI';
import { useUi } from '@/lib/i18n';
import AdminTeamManager from '@/components/AdminTeamManager';
import type { AdminController } from '../useAdminController';

export default function TeamTab({ admin }: { admin: AdminController }) {
  const { t } = useUi();
  const { activeMeta, ensureTab, isTabLoading, profile } = admin;
  return (
    <div className="space-y-6">
      <AdminPageHeader
        title={t('admin.team')}
        subtitle={t('admin.tab.teamDesc')}
        icon={activeMeta.icon}
        onRefresh={() => void ensureTab('team', true)}
        refreshing={isTabLoading}
      />
      <AdminTeamManager profile={profile!} />
    </div>
  );
}
