<script setup lang="ts">
import { WATERMARK_FONT_FAMILY } from '@/features/watermark'
import { STAGE_WATERMARK_INK } from '@/shared/lib'

defineProps<{
  mode: 'tile' | 'single'
  items: ReadonlyArray<{ x: number; y: number }>
  text: string
  opacity: number
  rotation: number
  fontSizePx: number
}>()
</script>

<template>
  <div class="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
    <!-- Tile: rotate whole lattice about center (export parity) -->
    <div
      v-if="mode === 'tile'"
      class="absolute top-1/2 left-1/2"
      :style="{
        opacity,
        transform: `rotate(${rotation}deg)`,
        fontFamily: WATERMARK_FONT_FAMILY,
        fontSize: `${fontSizePx}px`,
        color: STAGE_WATERMARK_INK,
      }"
    >
      <span
        v-for="(item, i) in items"
        :key="i"
        class="absolute whitespace-nowrap"
        :style="{
          left: `${item.x}px`,
          top: `${item.y}px`,
          transform: 'translate(-50%, -50%)',
        }"
      >
        {{ text }}
      </span>
    </div>
    <!-- Single: one anchored label -->
    <template v-else>
      <div
        v-for="(item, i) in items"
        :key="'s-' + i"
        class="absolute whitespace-nowrap"
        :style="{
          left: `${item.x}px`,
          top: `${item.y}px`,
          transform: `translate(-50%, -50%) rotate(${rotation}deg)`,
          fontFamily: WATERMARK_FONT_FAMILY,
          fontSize: `${fontSizePx}px`,
          opacity,
          color: STAGE_WATERMARK_INK,
        }"
      >
        {{ text }}
      </div>
    </template>
  </div>
</template>
