<script setup lang="ts">
import { computed } from "vue";
import type { EntryState, StatusReport } from "../api";
import { states } from "../states";

const props = defineProps<{ summary: StatusReport["summary"] }>();

const counts = computed(() => {
  const { ok, brokenLink, missingStored, conflict } = props.summary;
  const byState: [EntryState, number][] = [
    ["ok", ok],
    ["broken-link", brokenLink],
    ["missing-stored", missingStored],
    ["conflict", conflict],
  ];
  return byState.map(([state, count]) => ({ state, count, ...states[state] }));
});

const attention = computed(() => props.summary.total - props.summary.ok);

const headline = computed(() => {
  const { total } = props.summary;
  if (total === 0) return "Nothing tracked yet";
  if (attention.value === 0) return total === 1 ? "The tracked path is linked" : `All ${total} tracked paths are linked`;
  return `${attention.value} of ${total} tracked paths need attention`;
});
</script>

<template>
  <section aria-labelledby="health-heading" class="grid gap-5">
    <h2 id="health-heading" class="text-xl font-semibold tracking-tight text-balance sm:text-2xl">
      {{ headline }}
    </h2>

    <div v-if="summary.total > 0" class="flex h-2 gap-0.5 overflow-hidden rounded-full bg-raised" aria-hidden="true">
      <template v-for="item in counts" :key="item.state">
        <div v-if="item.count > 0" :class="item.dot" :style="{ flexGrow: item.count }" />
      </template>
    </div>

    <dl class="grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-line bg-line sm:grid-cols-4">
      <div v-for="item in counts" :key="item.state" class="grid gap-1 bg-surface px-4 py-3">
        <dt class="flex items-center gap-2 text-xs text-muted">
          <span class="size-2 shrink-0 rounded-full" :class="item.dot" aria-hidden="true" />
          {{ item.label }}
        </dt>
        <dd class="text-2xl font-semibold tabular-nums" :class="{ 'text-muted': item.count === 0 }">
          {{ item.count }}
        </dd>
      </div>
    </dl>
  </section>
</template>
