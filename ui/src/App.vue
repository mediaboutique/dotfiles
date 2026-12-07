<script setup lang="ts">
import { RotateCwIcon, TriangleAlertIcon, XIcon } from "@lucide/vue";
import { Button } from "@ui-sdk/vue/button";
import { Preferences } from "@ui-sdk/vue/preferences";
import { Toast, ToastClose, ToastDescription, ToastRegion, ToastTitle, toast } from "@ui-sdk/vue/toast";
import { nextTick, onMounted, ref } from "vue";
import { displayPath, fetchStatus, unlinkPath, type EntryStatus, type StatusReport } from "./api";
import { secondaryButton } from "./buttons";
import { colorScheme } from "./color-scheme";
import ColorSchemeToggle from "./components/ColorSchemeToggle.vue";
import EntriesTable from "./components/EntriesTable.vue";
import HealthSummary from "./components/HealthSummary.vue";

const report = ref<StatusReport | null>(null);
const loadError = ref<string | null>(null);

async function load(): Promise<void> {
  try {
    report.value = await fetchStatus();
    loadError.value = null;
  } catch (error) {
    loadError.value = (error as Error).message;
  }
}

// Rejecting keeps the confirm dialog open and shows the error there.
async function unlink(entry: EntryStatus): Promise<void> {
  await unlinkPath(entry.original);
  const path = displayPath(entry.original, entry.type);

  try {
    report.value = await fetchStatus();
    await nextTick();
  } catch {
    toast.warning(`Unlinked ${path}`, { description: "Reload the page to update the list." });
    return;
  }
  toast.success(`Unlinked ${path}`, { description: "It is back at its original location." });
}

onMounted(load);
</script>

<template>
  <Preferences :preferences="[colorScheme]" />

  <div class="mx-auto grid max-w-5xl gap-10 px-5 py-8 sm:px-8 sm:py-12">
    <header class="grid gap-5 border-b border-line pb-8">
      <div class="flex items-center justify-between gap-4">
        <h1 class="font-mono text-lg font-semibold tracking-tight">
          <span class="text-muted">~/.</span>dotfiles
        </h1>
        <ColorSchemeToggle />
      </div>
      <dl v-if="report" class="grid min-w-0 grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-1 text-xs">
        <dt class="text-muted">Storage</dt>
        <dd class="truncate font-mono" :title="report.config.repoPath">{{ report.config.repoPath }}/</dd>
        <dt class="text-muted">Remote</dt>
        <dd class="truncate font-mono" :title="report.config.remote">{{ report.config.remote }}</dd>
      </dl>
    </header>

    <main class="grid gap-12">
      <div
        v-if="loadError"
        role="alert"
        class="grid justify-items-start gap-4 rounded-xl border border-line bg-surface p-6 text-sm"
      >
        <div class="flex items-start gap-3">
          <TriangleAlertIcon class="mt-0.5 size-4 shrink-0 text-conflict" aria-hidden="true" />
          <div class="grid gap-1">
            <p class="font-medium">Could not load the status of your dotfiles.</p>
            <p class="break-words text-muted">{{ loadError }}</p>
          </div>
        </div>
        <Button :class="secondaryButton" pending-announcement="Loading status" @click="load">
          <RotateCwIcon class="size-3.5" aria-hidden="true" />
          <span>Try again</span>
        </Button>
      </div>

      <div v-else-if="!report" class="grid gap-12" role="status">
        <span class="sr-only">Loading status…</span>
        <div class="grid gap-5 motion-safe:animate-pulse">
          <div class="h-7 w-72 max-w-full rounded-md bg-raised" />
          <div class="h-2 rounded-full bg-raised" />
          <div class="h-[4.5rem] rounded-xl bg-raised" />
        </div>
        <div class="h-48 rounded-xl bg-raised motion-safe:animate-pulse" />
      </div>

      <template v-else>
        <HealthSummary :summary="report.summary" />
        <EntriesTable :entries="report.entries" :repo-path="report.config.repoPath" :unlink="unlink" />
      </template>
    </main>
  </div>

  <ToastRegion side="bottom" align="end">
    <Toast
      class="flex items-start gap-3 rounded-xl border border-line bg-surface p-4 text-sm text-ink shadow-lg data-[type=error]:border-conflict/40"
    >
      <span
        class="mt-1.5 size-2 shrink-0 rounded-full bg-muted in-data-[type=success]:bg-ok in-data-[type=warning]:bg-broken in-data-[type=error]:bg-conflict"
        aria-hidden="true"
      />
      <div class="grid min-w-0 flex-1 gap-0.5">
        <ToastTitle class="font-medium break-words" />
        <ToastDescription class="text-muted" />
      </div>
      <ToastClose
        aria-label="Dismiss"
        class="-m-1 rounded-md p-1 text-muted transition-colors hover:bg-raised hover:text-ink"
      >
        <XIcon class="size-3.5" aria-hidden="true" />
      </ToastClose>
    </Toast>
  </ToastRegion>
</template>
