export function formatBuildVersion(
  buildTime: string = __BUILD_TIME__,
  gitSha: string = __GIT_SHA__
): string {
  const date = new Date(buildTime);
  const formatted = Number.isNaN(date.getTime())
    ? buildTime
    : date.toLocaleString('nb-NO', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit'
      });
  return gitSha ? `${formatted} (${gitSha})` : formatted;
}

export function BuildVersion({ className = '' }: { className?: string }) {
  return (
    <p className={`text-[11px] text-app-muted tabular-nums ${className}`}>
      Versjon: {formatBuildVersion()}
    </p>
  );
}
