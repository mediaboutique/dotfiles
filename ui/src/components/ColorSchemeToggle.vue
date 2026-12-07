<script setup lang="ts">
import { MonitorIcon, MoonIcon, SunIcon } from "@lucide/vue";
import type { ColorSchemeValue } from "@ui-sdk/core";
import { usePreference } from "@ui-sdk/vue/preferences";
import { SegmentedControl, SegmentedControlIndicator, SegmentedControlItem } from "@ui-sdk/vue/segmented-control";
import { colorScheme } from "../color-scheme";

const scheme = usePreference(colorScheme);

const options = [
  { value: "system", label: "System", icon: MonitorIcon },
  { value: "light", label: "Light", icon: SunIcon },
  { value: "dark", label: "Dark", icon: MoonIcon },
] as const;

function choose(value: string | null): void {
  if (value) colorScheme.set(value as ColorSchemeValue);
}
</script>

<template>
  <SegmentedControl
    aria-label="Color scheme"
    :value="scheme.value"
    class="relative isolate inline-flex rounded-lg border border-line bg-raised p-0.5"
    @value-change="choose"
  >
    <SegmentedControlIndicator
      class="absolute top-(--segmented-control-indicator-top) left-(--segmented-control-indicator-left) -z-10 h-(--segmented-control-indicator-height) w-(--segmented-control-indicator-width) rounded-md bg-surface shadow-sm transition-[left,width] duration-200 not-data-visible:hidden data-[activation-direction=none]:transition-none motion-reduce:transition-none"
    />
    <SegmentedControlItem
      v-for="option in options"
      :key="option.value"
      :value="option.value"
      :aria-label="option.label"
      :title="option.label"
      class="grid size-7 place-items-center rounded-md text-muted transition-colors hover:text-ink data-checked:text-ink"
    >
      <component :is="option.icon" class="size-3.5" aria-hidden="true" />
    </SegmentedControlItem>
  </SegmentedControl>
</template>
