export function getLogStatusBadgeClass(status: string): string {
  return status === 'success' ? 'badge-success' : status === 'failed' ? 'badge-failed' : 'badge-progress';
}

export function logStatusLabel(status: string, t: (key: string) => string): string {
  return status === 'in_progress' ? t('status.inProgress') : status === 'success' ? t('status.success') : t('status.failed');
}
