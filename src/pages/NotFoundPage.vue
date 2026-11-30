<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { RouterLink } from 'vue-router'

const { t } = useI18n()
</script>

<template>
  <section
    class="flex h-full min-h-0 flex-col items-center justify-center gap-3 rounded-xl border border-border bg-surface px-6 text-center shadow-sm"
  >
    <h1 class="text-lg font-semibold text-ink">{{ t('notFound.title') }}</h1>
    <p class="text-sm text-ink-muted">{{ t('notFound.body') }}</p>
    <RouterLink
      to="/"
      class="mt-2 rounded-md border border-brand/30 bg-brand/10 px-3 py-1.5 text-sm font-medium text-brand-fg hover:bg-brand/15 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
    >
      {{ t('notFound.backHome') }}
    </RouterLink>
  </section>
</template>
