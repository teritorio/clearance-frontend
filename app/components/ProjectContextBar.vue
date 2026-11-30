<script setup lang="ts">
import type { InitializedProject } from '~/libs/types'
import { ArrowRight, CircleCheck, Clock, Setting } from '@element-plus/icons-vue'

defineProps<{
  project: InitializedProject
  projectSlug: string
  lastUpdateCompact: string | null
  lastUpdateTitle: string | undefined
}>()

const route = useRoute()
const isValidatorsPage = computed(() => route.path.endsWith('/settings'))
</script>

<template>
  <div class="context-bar">
    <div class="context-left">
      <div class="project-title-row">
        <span class="project-title">{{ useI18nHash(project.title) }}</span>
        <span
          v-for="tag in project.project_tags"
          :key="tag"
          class="tag"
          :style="{
            background: useTagColor(tag).bg,
            color: useTagColor(tag).color,
            borderColor: useTagColor(tag).border,
          }"
        >{{ tag }}</span>
      </div>
      <p v-if="useI18nHash(project.description)" class="project-description">
        {{ useI18nHash(project.description) }}
      </p>
    </div>
    <div class="context-stats">
      <span v-if="lastUpdateCompact" class="stat stat-time" :title="lastUpdateTitle">
        <el-icon aria-hidden="true"><Clock /></el-icon>{{ lastUpdateCompact }}
      </span>
      <span v-if="project.to_be_validated" class="stat stat-pending" :title="$t('project.toBeValidated')">
        <el-icon aria-hidden="true"><CircleCheck /></el-icon>{{ project.to_be_validated }}
      </span>
      <nuxt-link v-if="isValidatorsPage" :to="`/${projectSlug}/changes_logs`" class="details-link">
        <el-button text type="primary">
          {{ $t('project.details') }}<el-icon class="el-icon--right" aria-hidden="true">
            <ArrowRight />
          </el-icon>
        </el-button>
      </nuxt-link>
      <nuxt-link v-else :to="`/${projectSlug}/settings`" class="details-link">
        <el-button text type="primary">
          {{ $t('project.settings') }}<el-icon class="el-icon--right" aria-hidden="true">
            <Setting />
          </el-icon>
        </el-button>
      </nuxt-link>
    </div>
  </div>
</template>

<style scoped>
.context-bar {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 0 1.5rem;
  min-height: 56px;
  flex-shrink: 0;
  background: var(--el-fill-color-light);
  border-bottom: 1px solid var(--el-border-color-light);
  box-shadow: 0 1px 4px rgba(0, 0, 0, 0.06);
}

.context-left {
  display: flex;
  flex-direction: column;
  justify-content: center;
  gap: 2px;
  flex: 1;
  min-width: 0;
  overflow: hidden;
  padding: 6px 0;
}

.project-title-row {
  display: flex;
  align-items: center;
  gap: 8px;
  overflow: hidden;
}

.project-title {
  font-size: 1.05rem;
  font-weight: 700;
  color: var(--el-text-color-primary);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.project-description {
  margin: 0;
  font-size: 0.8rem;
  color: var(--el-text-color-secondary);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.tag {
  display: inline-block;
  padding: 1px 7px;
  border-radius: 4px;
  border: 1px solid;
  font-size: 11px;
  line-height: 18px;
  font-weight: 500;
  white-space: nowrap;
  flex-shrink: 0;
  background: var(--el-bg-color) !important;
}

.context-stats {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-shrink: 0;
}

.details-link {
  display: flex;
  align-items: center;
  text-decoration: none;
}

.details-link :deep(.el-button) {
  font-size: 1rem;
  font-weight: 700;
  padding: 4px 10px;
  height: auto;
}

.stat {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  font-size: 1rem;
  font-weight: 700;
  border-radius: 10px;
  padding: 4px 10px;
  white-space: nowrap;
}

.stat .el-icon {
  font-size: 1rem;
}

.stat-time {
  color: var(--el-color-info-dark-2);
  background: var(--el-bg-color);
  border: 1px solid var(--el-color-info-light-5);
}

.stat-pending {
  color: var(--el-color-primary-dark-2);
  background: var(--el-bg-color);
  border: 1px solid var(--el-color-primary-light-5);
}
</style>
