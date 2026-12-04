<script setup lang="ts">
withDefaults(
  defineProps<{
    label: string
    disabled?: boolean
    /** When set, the button is a toggle and reflects the pressed/selected state. */
    pressed?: boolean
  }>(),
  { disabled: false },
)
</script>

<template>
  <button
    type="button"
    class="rounded border p-1.5 disabled:opacity-40"
    :class="
      pressed
        ? 'border-brand bg-brand/10 text-brand-fg ring-1 ring-brand hover:bg-brand/10 hover:text-brand-fg'
        : 'border-border bg-surface text-ink-muted hover:bg-brand/10 hover:text-brand-fg'
    "
    :disabled="disabled"
    :title="label"
    :aria-label="label"
    :aria-pressed="pressed === undefined ? undefined : pressed"
  >
    <slot />
  </button>
</template>
