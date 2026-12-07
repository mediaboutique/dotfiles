<script setup lang="ts">
import { CornerDownRightIcon, FileIcon, FolderIcon, LoaderCircleIcon, UnlinkIcon } from "@lucide/vue";
import {
  AlertDialog,
  AlertDialogBackdrop,
  AlertDialogClose,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogTitle,
  AlertDialogTrigger,
  createAlertDialogController,
} from "@ui-sdk/vue/alert-dialog";
import { useTemplateRef } from "vue";
import { canUnlink, displayPath, type EntryStatus } from "../api";
import { primaryButton, secondaryButton } from "../buttons";
import { states } from "../states";

defineProps<{
  entries: EntryStatus[];
  repoPath: string;
  unlink: (entry: EntryStatus) => Promise<void>;
}>();

// One dialog serves every row: each row's trigger passes its entry as the payload.
const unlinkDialog = createAlertDialogController<EntryStatus>();
const UnlinkDialogContent = AlertDialogContent<EntryStatus>;

// After an unlink the row and its trigger are gone, so focus falls back to the table heading.
const heading = useTemplateRef<HTMLElement>("heading");
let opener: HTMLElement | null = null;

function onOpenChange(open: boolean) {
  if (open) opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
}

function finalFocus(): HTMLElement | null {
  return opener?.isConnected ? opener : heading.value;
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : "";
}
</script>

<template>
  <section aria-labelledby="paths-heading" class="grid gap-3">
    <div class="flex items-baseline gap-2">
      <h2 id="paths-heading" ref="heading" tabindex="-1" class="text-sm font-semibold">Tracked paths</h2>
      <span class="text-sm text-muted tabular-nums">{{ entries.length }}</span>
    </div>

    <div class="overflow-hidden rounded-xl border border-line bg-surface">
      <div v-if="entries.length === 0" class="grid justify-items-start gap-2 px-6 py-10 text-sm">
        <p class="font-medium">No paths are tracked yet.</p>
        <p class="text-muted">
          Start tracking a file or directory from your terminal:
          <code class="ml-1 rounded-md bg-raised px-1.5 py-0.5 font-mono text-xs text-ink">dotfiles link ~/.zshrc</code>
        </p>
      </div>

      <div v-else class="overflow-x-auto" role="region" tabindex="0" aria-labelledby="paths-heading">
        <table class="w-full min-w-[40rem] text-left text-sm">
          <thead class="text-xs text-muted">
            <tr class="border-b border-line">
              <th scope="col" class="w-40 px-4 py-2.5 font-medium">State</th>
              <th scope="col" class="px-4 py-2.5 font-medium">Path</th>
              <th scope="col" class="w-24 px-4 py-2.5 font-medium">Type</th>
              <th scope="col" class="w-px px-4 py-2.5"><span class="sr-only">Actions</span></th>
            </tr>
          </thead>
          <tbody class="divide-y divide-line">
            <tr v-for="entry in entries" :key="entry.original" class="align-top transition-colors hover:bg-raised/50">
              <td class="px-4 py-3.5">
                <span class="inline-flex items-center gap-2 whitespace-nowrap">
                  <span class="size-2 shrink-0 rounded-full" :class="states[entry.state].dot" aria-hidden="true" />
                  {{ states[entry.state].label }}
                </span>
              </td>
              <td class="px-4 py-3.5">
                <div class="grid gap-1">
                  <code class="font-mono text-[0.8125rem] break-all text-ink">{{ displayPath(entry.original, entry.type) }}</code>
                  <span class="flex items-start gap-1.5 text-xs text-muted">
                    <CornerDownRightIcon class="mt-px size-3.5 shrink-0" aria-hidden="true" />
                    <span class="sr-only">Stored at</span>
                    <code class="font-mono break-all">{{ displayPath(entry.stored, entry.type) }}</code>
                  </span>
                  <p v-if="entry.details" class="text-xs break-words text-danger-ink">{{ entry.details }}</p>
                </div>
              </td>
              <td class="px-4 py-3.5 text-muted">
                <span class="inline-flex items-center gap-1.5">
                  <FolderIcon v-if="entry.type === 'dir'" class="size-3.5" aria-hidden="true" />
                  <FileIcon v-else class="size-3.5" aria-hidden="true" />
                  {{ entry.type === "dir" ? "Directory" : "File" }}
                </span>
              </td>
              <td class="px-4 py-2.5 text-right">
                <AlertDialogTrigger
                  :controller="unlinkDialog"
                  :payload="entry"
                  :disabled="!canUnlink(entry)"
                  :aria-label="`Unlink ${entry.original}`"
                  :class="secondaryButton"
                >
                  <UnlinkIcon class="size-3.5" aria-hidden="true" />
                  <span>Unlink</span>
                </AlertDialogTrigger>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>

    <AlertDialog :controller="unlinkDialog" pending-announcement="Unlinking" @open-change="onOpenChange">
      <AlertDialogBackdrop
        class="fixed inset-0 z-50 bg-black/40 transition-opacity duration-200 data-starting-style:opacity-0 data-ending-style:opacity-0"
      />
      <UnlinkDialogContent
        v-slot="{ state }"
        :final-focus="finalFocus"
        class="fixed inset-0 z-50 m-auto grid h-fit max-h-[calc(100dvh-2rem)] w-[min(30rem,calc(100%-2rem))] gap-5 overflow-y-auto rounded-2xl border border-line bg-surface p-6 text-sm text-ink shadow-2xl transition-[opacity,translate,scale] duration-200 ease-out data-starting-style:translate-y-2 data-starting-style:scale-97 data-starting-style:opacity-0 data-ending-style:translate-y-2 data-ending-style:scale-97 data-ending-style:opacity-0 motion-reduce:transition-none"
      >
        <template v-if="state.payload">
          <div class="grid gap-2">
            <AlertDialogTitle class="text-base font-semibold">
              Unlink <code class="font-mono">{{ displayPath(state.payload.original, state.payload.type) }}</code>?
            </AlertDialogTitle>
            <AlertDialogDescription class="text-muted">
              Dotfiles moves the {{ state.payload.type === "dir" ? "directory" : "file" }} out of your repository, back
              to its original location, and stops tracking it. Run <code class="font-mono text-ink">dotfiles push</code>
              afterwards to record the change in your remote.
            </AlertDialogDescription>
          </div>

          <dl class="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 rounded-lg bg-raised px-4 py-3 font-mono text-xs">
            <dt class="text-muted">from</dt>
            <dd class="break-all">{{ displayPath(`${repoPath}/${state.payload.stored}`, state.payload.type) }}</dd>
            <dt class="text-muted">to</dt>
            <dd class="break-all">{{ displayPath(state.payload.original, state.payload.type) }}</dd>
          </dl>

          <AlertDialogClose value="confirm" @action="() => unlink(state.payload!)">
            <template #render="{ props: confirmProps, state: confirmState }">
              <div class="grid gap-3">
                <p v-if="confirmState.error" role="alert" class="text-danger-ink">
                  {{ errorMessage(confirmState.error) }}
                </p>
                <div class="flex justify-end gap-2">
                  <AlertDialogClose :class="secondaryButton">Cancel</AlertDialogClose>
                  <button v-bind="confirmProps" :class="primaryButton">
                    <LoaderCircleIcon
                      v-if="confirmState.pending"
                      class="size-3.5 animate-spin motion-reduce:animate-none"
                      aria-hidden="true"
                    />
                    <UnlinkIcon v-else class="size-3.5" aria-hidden="true" />
                    <span>{{ confirmState.error ? "Try again" : "Unlink" }}</span>
                  </button>
                </div>
              </div>
            </template>
          </AlertDialogClose>
        </template>
      </UnlinkDialogContent>
    </AlertDialog>
  </section>
</template>
