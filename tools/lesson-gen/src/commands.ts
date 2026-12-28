// Verification commands are data here. Only these exact forms are accepted.
export function isAllowedCommand(command: string): boolean {
  if (command.trim() !== command) return false;
  const fixed = new Set([
    'git status', 'git log --oneline', 'git branch', 'git remote -v',
    'git diff --stat', 'git rev-parse', 'git rev-parse --show-toplevel',
    'git rev-parse --is-inside-work-tree', 'git rev-parse --abbrev-ref HEAD'
  ]);
  return fixed.has(command) || /^git config --get [a-zA-Z][a-zA-Z0-9.-]*\.[a-zA-Z][a-zA-Z0-9.-]*$/.test(command);
}
