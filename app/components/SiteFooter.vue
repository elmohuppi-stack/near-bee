<template>
  <footer class="site-footer">
    <div class="site-footer__inner">
      <p class="site-footer__mark">© {{ new Date().getFullYear() }} Repère</p>
      <LegalLinks />
    </div>
  </footer>
</template>

<style scoped>
.site-footer {
  border-top: 1px solid var(--line-2);
  background: var(--surface);
}

.site-footer__inner {
  max-width: 1440px;
  margin: 0 auto;
  padding: 16px 20px;
  display: flex;
  flex-direction: column;
  gap: 8px;
}

@media (min-width: 640px) {
  .site-footer__inner {
    flex-direction: row;
    align-items: center;
    justify-content: space-between;
  }
}

.site-footer__mark {
  margin: 0;
  font-size: 13px;
  color: var(--ink-3);
}
</style>
