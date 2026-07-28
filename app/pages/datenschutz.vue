<script setup lang="ts">
const { privacy, hasPlaceholders } = useLegal()
</script>

<template>
  <LegalDocumentView
    :document="privacy"
    :show-draft-notice="hasPlaceholders"
  />
</template>
