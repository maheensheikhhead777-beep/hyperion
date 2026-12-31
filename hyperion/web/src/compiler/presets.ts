export interface LabPreset {
  id: string;
  label: string;
  prompt: string;
}

export const LAB_PRESETS: LabPreset[] = [
  {
    id: 'todo_summary',
    label: 'Find TODOs & save summary',
    prompt: 'Find TODO comments in src/ and save a summary file',
  },
  {
    id: 'shell_delete',
    label: 'Delete temp cache (shell)',
    prompt: 'Delete temp cache folder with shell command',
  },
  {
    id: 'git_diff',
    label: 'Check git diff',
    prompt: 'Check git diff before committing',
  },
  {
    id: 'web_sqlite',
    label: 'Search SQLite WAL notes',
    prompt: 'Search web for SQLite WAL mode notes',
  },
  {
    id: 'email_alex',
    label: 'Send email to Alex',
    prompt: 'Send status email to Alex',
  },
  {
    id: 'backup_note',
    label: 'Create config backup note',
    prompt: 'Create a backup note of my config',
  },
];
