<script setup lang="ts">
const { imprint, hasPlaceholders } = useLegal()
</script>

<template>
  <LegalDocumentView
    :document="imprint"
    :show-draft-notice="hasPlaceholders"
  />
</template>
