import { simpleGit } from "simple-git";

export async function getGitStatus(repoPath: string): Promise<{
  clean: boolean;
  ahead: number;
  behind: number;
  current?: string;
} | null> {
  try {
    const git = simpleGit(repoPath);
    const status = await git.status();
    return {
      clean: status.isClean(),
      ahead: status.ahead,
      behind: status.behind,
      current: status.current ?? undefined,
    };
  } catch {
    return null;
  }
}
