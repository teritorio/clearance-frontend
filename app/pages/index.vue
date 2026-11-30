<script setup lang="ts">
import type { InitializedProject, UninitializedProject } from '~/libs/types'
import { CircleClose, RefreshLeft, Search } from '@element-plus/icons-vue'
import { isInitializedProject } from '~/libs/types'

const user = useUser()

const { data } = await useProjectsData()

const initializedProjects = computed<InitializedProject[]>(() =>
  (data.value?.projects ?? []).filter(isInitializedProject) as InitializedProject[],
)

const uninitializedProjects = computed<UninitializedProject[]>(() =>
  (data.value?.projects ?? []).filter((p) => !isInitializedProject(p)) as UninitializedProject[],
)

const myProjects = computed<InitializedProject[]>(() =>
  initializedProjects.value.filter((p) => user.value?.projects.includes(p.id) ?? false),
)

const otherProjects = computed<InitializedProject[]>(() =>
  initializedProjects.value.filter((p) => !user.value?.projects.includes(p.id)),
)

const searchQuery = ref('')
const selectedTags = ref<string[]>([])
const { locale, t } = useI18n()

// Set page title
useHead({
  title: t('page.index.documentTitle'),
})

const allTags = computed(() => {
  const tags = new Set<string>()
  initializedProjects.value.forEach((p) => p.project_tags.forEach((t) => tags.add(t)))
  return [...tags].sort()
})

function getLocalizedTitle(project: InitializedProject): string {
  const m = project.title
  return m[locale.value] || m.en || Object.values(m).find((v) => !!v) || ''
}

function filterProjects(projects: InitializedProject[]): InitializedProject[] {
  const q = searchQuery.value.toLowerCase()
  return projects.filter((p) => {
    const matchesSearch = !q || getLocalizedTitle(p).toLowerCase().includes(q)
    const matchesTags = !selectedTags.value.length || selectedTags.value.some((t) => p.project_tags.includes(t))
    return matchesSearch && matchesTags
  })
}

const filteredMyProjects = computed(() => filterProjects(myProjects.value))
const filteredOtherProjects = computed(() => filterProjects(otherProjects.value))

const totalFilteredCount = computed(() => filteredMyProjects.value.length + filteredOtherProjects.value.length)

const hasActiveFilters = computed(() => !!searchQuery.value || selectedTags.value.length > 0)

function resetSearch() {
  searchQuery.value = ''
  selectedTags.value = []
}

function toggleTag(tag: string, checked: boolean) {
  if (checked) {
    selectedTags.value = [...selectedTags.value, tag]
  }
  else {
    selectedTags.value = selectedTags.value.filter((t) => t !== tag)
  }
}

function tagFilterStyle(tag: string, checked: boolean) {
  if (checked) {
    return {
      background: 'var(--el-color-primary)',
      border: '1px solid var(--el-color-primary)',
      color: '#fff',
    }
  }
  const c = useTagColor(tag)
  return { background: c.bg, border: `1px solid ${c.border}`, color: c.color }
}
</script>

<template>
  <el-main>
    <h1 class="sr-only">
      {{ $t('page.index.heading') }}
    </h1>
    <el-container direction="vertical">
      <div :class="initializedProjects.length ? 'hero' : 'search-bar'">
        <LazyProjectsOverviewMap v-if="initializedProjects.length" :projects="initializedProjects" />
        <div :class="initializedProjects.length ? 'search-overlay' : null">
          <el-input
            v-model="searchQuery"
            :placeholder="$t('page.index.search')"
            :prefix-icon="Search"
            size="large"
            autofocus
            class="search-input"
          >
            <template #suffix>
              <button
                v-if="searchQuery"
                type="button"
                class="search-clear"
                :aria-label="$t('page.index.clearSearch')"
                @click="searchQuery = ''"
              >
                <el-icon aria-hidden="true">
                  <CircleClose />
                </el-icon>
              </button>
            </template>
          </el-input>
          <div v-if="allTags.length" class="tag-filters">
            <el-check-tag
              v-for="tag in allTags"
              :key="tag"
              :checked="selectedTags.includes(tag)"
              :style="tagFilterStyle(tag, selectedTags.includes(tag))"
              @change="(checked) => toggleTag(tag, checked)"
            >
              {{ tag }}
            </el-check-tag>
          </div>
        </div>
      </div>

      <!-- Visually hidden live region for screen reader announcements -->
      <div v-if="hasActiveFilters" class="sr-only" aria-live="polite" aria-atomic="true">
        {{ $t('page.index.projectsFound', totalFilteredCount) }}
      </div>

      <template v-if="myProjects.length > 0">
        <h2 class="section-title">
          {{ $t('page.index.myProjects') }}
          <span class="section-count">{{ filteredMyProjects.length }}</span>
        </h2>
        <el-row :gutter="20" class="project-grid">
          <el-col v-for="project in filteredMyProjects" :key="project.id" :xs="24" :md="12" :lg="8">
            <Project :project="project" />
          </el-col>
        </el-row>
      </template>

      <h2 class="section-title">
        {{ $t('page.index.publicProjects') }}
        <span class="section-count">{{ filteredOtherProjects.length }}</span>
      </h2>
      <template v-if="filteredOtherProjects.length > 0">
        <el-row :gutter="20" class="project-grid">
          <el-col v-for="project in filteredOtherProjects" :key="project.id" :xs="24" :md="12" :lg="8">
            <Project :project="project" />
          </el-col>
        </el-row>
      </template>
      <div v-else class="empty-state">
        <el-empty
          :description="hasActiveFilters ? $t('page.index.noResults') : $t('page.index.empty')"
          :image-size="80"
        >
          <el-button v-if="hasActiveFilters" type="primary" plain :icon="RefreshLeft" @click="resetSearch">
            {{ $t('page.index.resetSearch') }}
          </el-button>
        </el-empty>
      </div>

      <template v-if="uninitializedProjects?.length">
        <details class="uninitialized-section">
          <summary class="section-title">
            {{ $t('page.index.uninitializedProjects') }}
            <span class="section-count">{{ uninitializedProjects.length }}</span>
          </summary>
          <el-row :gutter="20" class="project-grid uninitialized-grid">
            <el-col v-for="project in uninitializedProjects" :key="project.id" :xs="24" :md="12" :lg="8">
              <el-card shadow="never" class="ghost-card">
                <div class="ghost-card-inner">
                  <span class="project-id">{{ project.id }}</span>
                </div>
              </el-card>
            </el-col>
          </el-row>
        </details>
      </template>
    </el-container>
  </el-main>
</template>

<style scoped>
.hero {
  position: relative;
  margin-bottom: 2rem;
}

.hero::after {
  content: '';
  position: absolute;
  bottom: 0;
  left: 0;
  right: 0;
  height: 60%;
  background: linear-gradient(to bottom, transparent, rgba(10, 10, 20, 0.6));
  pointer-events: none;
}

.hero :deep(.map-wrapper) {
  margin-bottom: 0;
}

.search-overlay {
  position: absolute;
  bottom: 0;
  left: 0;
  right: 0;
  padding: 0.75rem 1.25rem 1.25rem;
  z-index: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.6rem;
}

.search-overlay .search-input {
  width: 55%;
  min-width: 360px;
}

@media (max-width: 640px) {
  .search-overlay .search-input {
    width: 100%;
    min-width: 0;
  }
}

.search-bar {
  display: flex;
  flex-direction: column;
  gap: 1rem;
  margin-bottom: 2rem;
  align-items: center;
}

.search-bar .search-input {
  width: 65%;
  min-width: 400px;
}

.search-bar .search-input :deep(.el-input__wrapper) {
  box-shadow: 0 4px 20px rgba(0, 0, 0, 0.12);
  border-radius: 12px;
  padding: 8px 20px;
  font-size: 1.1rem;
}

.search-bar .search-input :deep(.el-input__inner) {
  height: 36px;
  font-size: 1.1rem;
}

.search-overlay .search-input :deep(.el-input__wrapper) {
  box-shadow: none;
  border-radius: 8px;
  padding: 6px 16px;
  background: rgba(255, 255, 255, 0.92);
  backdrop-filter: blur(6px);
  -webkit-backdrop-filter: blur(6px);
}

.search-input :deep(.el-input__prefix .el-icon) {
  font-size: 1.3rem;
  color: var(--el-text-color-placeholder);
}

.search-input :deep(.search-clear) {
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 1.4rem;
  color: var(--el-text-color-placeholder);
  cursor: pointer;
  background: none;
  border: none;
  padding: 0;
  margin: 0;
}

.search-input :deep(.search-clear:hover),
.search-input :deep(.search-clear:focus) {
  color: var(--el-text-color-regular);
}

.empty-state {
  padding: 2rem 0;
}

.tag-filters {
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem;
  align-items: center;
  justify-content: center;
}

.tag-filters :deep(.el-check-tag) {
  border-radius: 20px;
  padding: 5px 14px;
  font-size: 0.85rem;
  font-weight: 500;
  transition: filter 0.15s;
}

.search-overlay .tag-filters :deep(.el-check-tag) {
  text-shadow: 0 1px 2px rgba(0, 0, 0, 0.3);
  box-shadow: 0 1px 4px rgba(0, 0, 0, 0.25);
}

.tag-filters :deep(.el-check-tag:hover) {
  filter: brightness(0.92);
}

.section-title {
  display: flex;
  align-items: center;
  gap: 8px;
  cursor: default;
}

.section-count {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 22px;
  height: 22px;
  padding: 0 6px;
  border-radius: 11px;
  background: var(--el-fill-color);
  color: var(--el-text-color-secondary);
  font-size: 0.75rem;
  font-weight: 600;
}

.uninitialized-section {
  margin-top: 1rem;
}

.uninitialized-section > summary {
  cursor: pointer;
  list-style: none;
  user-select: none;
}

.uninitialized-section > summary::before {
  content: '▶';
  display: inline-block;
  font-size: 0.6rem;
  margin-right: 6px;
  transition: transform 0.2s;
  color: var(--el-text-color-placeholder);
}

.uninitialized-section[open] > summary::before {
  transform: rotate(90deg);
}

.uninitialized-grid {
  margin-top: 1rem;
}

.project-grid :deep(.el-col) {
  margin-bottom: 20px;
}

.ghost-card {
  background-color: var(--el-bg-color);
  border-style: dashed;
  cursor: default;
}

.ghost-card-inner {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem;
}

.project-id {
  font-weight: 600;
  color: var(--el-text-color-primary);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

/* Visually hidden but accessible to screen readers */
.sr-only {
  position: absolute;
  width: 1px;
  height: 1px;
  padding: 0;
  margin: -1px;
  overflow: hidden;
  clip: rect(0, 0, 0, 0);
  white-space: nowrap;
  border: 0;
}
</style>
