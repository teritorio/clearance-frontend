<script setup lang="ts">
import type { IFeature, LoChaData } from '@teritorio/openstreetmap-logical-history-component'
import type { ClearanceApiLink, ClearanceLoChaData, ClearanceMatch, ValidatorAction } from '~/composables/useChangesLogs'
import type { Validators as ValidatorsType } from '~/libs/types'
import { ArrowDown, ArrowUp } from '@element-plus/icons-vue'
import { LoCha } from '@teritorio/openstreetmap-logical-history-component'
import dayjs from 'dayjs'
import en from 'dayjs/locale/en-gb'
import es from 'dayjs/locale/es'
import fr from 'dayjs/locale/fr'
import relativeTime from 'dayjs/plugin/relativeTime'
import { uniq } from 'underscore'
import { getAfterDates, getAfterUsers, toLoChaData } from '~/composables/useChangesLogs'
import { getValidators } from '~/libs/types'

definePageMeta({
  validate({ params }) {
    // eslint-disable-next-line e18e/prefer-static-regex -- definePageMeta is a compiler macro, cannot reference outer scope
    return /^[-\w:]+$/.test(params.project as string)
  },
})

const BATCH_SIZE = 3
const LOCHA_HASH_PATTERN = /^#locha-(-?\d+)-group-/

dayjs.extend(relativeTime)
const _daysjsLocale = { en, fr, es }

const { t, locale } = useI18n()

const mapLocale = computed(() => ({
  'CooperativeGesturesHandler.WindowsHelpText': t('map.gestureWindows'),
  'CooperativeGesturesHandler.MacHelpText': t('map.gestureMac'),
  'CooperativeGesturesHandler.MobileHelpText': t('map.gestureMobile'),
}))

const router = useRouter()
const route = useRoute()
const projectSlug = route.params.project as string
const config = useRuntimeConfig()
const nuxtApp = useNuxtApp()
const user = useUser()
const { data, status } = await useChangesLogs(projectSlug)
const { data: validators } = await useAsyncData(`validators:${projectSlug}`, () => getValidators(config.public.api, projectSlug), {
  lazy: true,
  getCachedData: (key) => (nuxtApp.payload.data[key] ?? nuxtApp.static.data[key]) as ValidatorsType | undefined,
})
const validatorDescriptions = computed<Record<string, string | null>>(() =>
  Object.fromEntries((validators.value ?? []).map((v) => [v.settings.id, v.settings.description])),
)
const pendingAcceptIds = ref(new Set<number>())
const pendingAcceptGroupKeys = ref(new Set<string>())
const showOverview = ref(false)

const lastUpdateCompact = computed(() => {
  const dateStr = data.value?.project.date_last_update
  if (!dateStr) {
    return null
  }
  const diff = dayjs().diff(dayjs(dateStr), 'minute')
  if (diff < 60) {
    return `${diff}${t('time.minutes')}`
  }
  if (diff < 60 * 24) {
    return `${Math.floor(diff / 60)}${t('time.hours')}`
  }
  if (diff < 60 * 24 * 30) {
    return `${Math.floor(diff / (60 * 24))}${t('time.days')}`
  }
  return `${Math.floor(diff / (60 * 24 * 30))}${t('time.months')}`
})

const lastUpdateTitle = computed(() => {
  const dateStr = data.value?.project.date_last_update
  if (!dateStr) {
    return undefined
  }
  return dayjs(dateStr).locale(locale.value).fromNow()
})

const isProjectUser = computed(() => {
  return !!user.value?.projects?.includes(projectSlug)
})

function getFeatureLinks(loCha: ClearanceLoChaData, feature: IFeature, groupIndex: number): ClearanceApiLink[] {
  const links = (loCha.metadata.links[groupIndex] ?? []) as ClearanceApiLink[]
  if (feature.properties.is_before) {
    const link = links.find((l) => l.before === feature.id || l.after === feature.id)
    return link ? [link] : []
  }
  return links.filter((l) => l.before === feature.id || l.after === feature.id)
}

function getBeforeFeature(loCha: ClearanceLoChaData, link: ClearanceApiLink): IFeature | undefined {
  return loCha.features.find((f) => f.id === link.before) as IFeature | undefined
}

function getRapprochementsCount(loCha: ClearanceLoChaData): number {
  return loCha.metadata.links.length
}

function uniqMatches(links: ClearanceApiLink[]): ClearanceMatch[] {
  const seen = new Set<string>()
  return links.flatMap((link) => link.matches).filter((match) => {
    const key = match.selectors.join(';')
    if (seen.has(key)) {
      return false
    }
    seen.add(key)
    return true
  })
}

const loChasWithFilter = computed(() => {
  if (!data.value?.loChas.length) {
    return []
  }

  return data.value.loChas.filter((loCha: ClearanceLoChaData) => {
    if (route.query.filterByUsers !== undefined
      && !getAfterUsers(loCha).includes(route.query.filterByUsers as string)) {
      return false
    }
    if (route.query.filterByDate !== undefined
      && !getAfterDates(loCha).includes(route.query.filterByDate as string)) {
      return false
    }
    return loCha.metadata.links.flat().some((link: ClearanceApiLink) =>
      (route.query.filterByAction === undefined
        || [
          ...Object.values(link.diff_attribs || {}),
          ...Object.values(link.diff_tags || {}),
        ].some(
          (actions: ValidatorAction[]) =>
            actions?.some(
              (action: ValidatorAction) => action.validator_id === route.query.filterByAction,
            ) || false,
        ))
        && (route.query.filterByUserGroups === undefined
          || link.matches.some((match) =>
            match.user_groups.includes(route.query.filterByUserGroups as string),
          ))
          && (route.query.filterBySelectors === undefined
            || link.matches.some((match) =>
              matchFilterBySelectors(match.selectors),
            )),
    )
  })
})

const sentinelRef = useTemplateRef<HTMLElement>('sentinel')
let loading = false

function visibleCountForHash(loChas: ClearanceLoChaData[]): number {
  if (!route.hash) {
    return BATCH_SIZE
  }
  const match = route.hash.match(LOCHA_HASH_PATTERN)
  if (!match) {
    return BATCH_SIZE
  }
  const loChaId = Number(match[1])
  const index = loChas.findIndex(
    (l: ClearanceLoChaData) => l.metadata.locha_id === loChaId,
  )
  if (index === -1) {
    return BATCH_SIZE
  }
  return Math.max(BATCH_SIZE, index + 1)
}

const visibleCount = ref(BATCH_SIZE)

watch(() => loChasWithFilter.value.length, () => {
  visibleCount.value = visibleCountForHash(loChasWithFilter.value)
}, { immediate: true })

const visibleLoChas = computed(() => {
  return loChasWithFilter.value.slice(0, visibleCount.value)
})

const loChaDataCache = new WeakMap<ClearanceLoChaData, LoChaData>()
const adaptedLoChaData = computed(() =>
  new Map(visibleLoChas.value.map((l) => {
    let cached = loChaDataCache.get(l)
    if (!cached) {
      cached = toLoChaData(l)
      loChaDataCache.set(l, cached)
    }
    return [l.metadata.locha_id, cached]
  })),
)

const hasMore = computed(() => {
  return visibleCount.value < loChasWithFilter.value.length
})

function loadMore() {
  if (loading || !hasMore.value) {
    return
  }
  loading = true
  requestAnimationFrame(() => {
    visibleCount.value += BATCH_SIZE
    loading = false
  })
}

let observer: IntersectionObserver | undefined

onMounted(() => {
  observer = new IntersectionObserver((entries) => {
    if (entries[0]?.isIntersecting) {
      loadMore()
    }
  })

  watch(sentinelRef, (el) => {
    observer!.disconnect()
    if (el) {
      observer!.observe(el)
    }
  }, { immediate: true })
})

onUnmounted(() => {
  observer?.disconnect()
})

const atomUrl = computed(() => `${config.public.api}/projects/${projectSlug}/changes_logs.atom`)

// Set page title dynamically
const pageTitle = computed(() => {
  const title = data.value?.project?.title
  const projectName = title
    ? (title[locale.value] || title.en || Object.values(title).find((v) => !!v) || projectSlug)
    : projectSlug
  return t('page.review.documentTitle', { project: projectName })
})

useHead({
  title: pageTitle,
  link: [
    {
      rel: 'alternate',
      type: 'application/atom+xml',
      href: atomUrl.value,
    },
  ],
})

async function handleAccept(loChaIds?: number[]) {
  if (!loChaIds) {
    loChaIds = loChasWithFilter.value.map((loCha: ClearanceLoChaData) => loCha.metadata.locha_id)
  }

  loChaIds.forEach((id) => pendingAcceptIds.value.add(id))

  try {
    await $fetch(`${config.public.api}/projects/${projectSlug}/changes_logs/accept`, {
      credentials: 'include',
      method: 'POST',
      headers: {
        'Accept': 'application/json',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(loChaIds),
    })

    if (data.value) {
      data.value.loChas = data.value.loChas.filter(
        (loCha) => !loChaIds!.includes(loCha.metadata.locha_id),
      )
    }

    ElMessage.success({
      duration: 3000,
      message: t('logs.accept_success'),
    })

    if (!loChasWithFilter.value.length) {
      resetFilters()
    }
  }
  catch {
    ElMessage.error({
      duration: 5000,
      message: t('logs.accept_error'),
    })
  }
  finally {
    loChaIds.forEach((id) => pendingAcceptIds.value.delete(id))
  }
}

async function handleAcceptGroup(loCha: ClearanceLoChaData, groupIndex: number) {
  const loChaId = loCha.metadata.locha_id
  const key = `${loChaId}-${groupIndex}`
  pendingAcceptIds.value.add(loChaId)
  pendingAcceptGroupKeys.value.add(key)

  try {
    const semanticGroup = loCha.metadata.linkSemanticGroups[groupIndex]
    await $fetch(`${config.public.api}/projects/${projectSlug}/changes_logs/${loChaId}/${semanticGroup}/accept`, {
      credentials: 'include',
      method: 'PUT',
      headers: {
        Accept: 'application/json',
      },
    })

    if (data.value) {
      const locha = data.value.loChas.find((l) => l.metadata.locha_id === loChaId)
      if (locha) {
        const newLinks = locha.metadata.links.filter((_, i) => i !== groupIndex)
        const newLinkSemanticGroups = locha.metadata.linkSemanticGroups.filter((_, i) => i !== groupIndex)
        const newFeatures = locha.features
          .filter((f) => f.properties.links !== groupIndex)
          .map((f) => ({
            ...f,
            properties: {
              ...f.properties,
              links: f.properties.links > groupIndex ? f.properties.links - 1 : f.properties.links,
            },
          }))
        if (newLinks.length === 0) {
          data.value.loChas = data.value.loChas.filter((l) => l.metadata.locha_id !== loChaId)
        }
        else {
          data.value.loChas = data.value.loChas.map((l) =>
            l.metadata.locha_id !== loChaId
              ? l
              : { ...l, features: newFeatures, metadata: { ...l.metadata, links: newLinks, linkSemanticGroups: newLinkSemanticGroups } },
          )
        }
      }
    }

    ElMessage.success({
      duration: 3000,
      message: t('logs.accept_success'),
    })

    if (!loChasWithFilter.value.length) {
      resetFilters()
    }
  }
  catch {
    ElMessage.error({
      duration: 5000,
      message: t('logs.accept_error'),
    })
  }
  finally {
    pendingAcceptGroupKeys.value.delete(key)
    pendingAcceptIds.value.delete(loChaId)
  }
}

async function resetFilters() {
  await router.replace({ ...route, query: undefined })
}

function matchFilterBySelectors(selectors: string[]) {
  return route.query.filterBySelectors !== undefined && selectors.includes(route.query.filterBySelectors as string)
}

function getGroupChangesets(loCha: ClearanceLoChaData, groupIndex: number) {
  const changesetIds = new Set(
    loCha.features
      .filter((f) => f.properties.links === groupIndex)
      .map((f) => f.properties.changeset_id),
  )
  return (loCha.metadata.changesets ?? []).filter((c) => changesetIds.has(c.id))
}
</script>

<template>
  <el-main>
    <h1 class="sr-only">
      {{ $t('page.changes_logs.heading') }} — {{ data?.project ? useI18nHash(data.project.title) : projectSlug }}
    </h1>
    <el-alert v-if="status === 'idle' && !data" :title="$t('logs.no_data')" type="warning" />
    <project-context-bar
      v-if="data"
      :project="data.project"
      :project-slug="projectSlug"
      :last-update-compact="lastUpdateCompact"
      :last-update-title="lastUpdateTitle"
    />
    <div v-else class="context-bar-placeholder" />
    <el-container v-if="data && status === 'success'" direction="vertical" class="changes-container">
      <div class="locha-list">
        <div class="filter-bar">
          <log-validator-bulk
            v-if="isProjectUser && Object.keys(route.query).length"
            :count="loChasWithFilter.length"
            @bulk-validation="handleAccept"
          />
          <log-filters :lo-chas="data.loChas" />
          <el-button text size="small" @click="showOverview = !showOverview">
            {{ $t('logs.overview') }}<el-icon class="el-icon--right" aria-hidden="true">
              <ArrowUp v-if="showOverview" /><ArrowDown v-else />
            </el-icon>
          </el-button>
        </div>
        <log-filters-overview v-if="showOverview" :lo-chas="data.loChas" />
        <el-divider v-if="showOverview" />
        <template v-if="loChasWithFilter.length">
          <el-space fill :size="20">
            <el-card
              v-for="loCha in visibleLoChas"
              :key="loCha.metadata.locha_id"
              class="locha-card"
              :class="{
                'locha-card--pending': pendingAcceptIds.has(loCha.metadata.locha_id),
                'locha-card--multi': getRapprochementsCount(loCha) > 1,
              }"
              style="--el-card-padding: 0;"
            >
              <template v-if="getRapprochementsCount(loCha) > 1" #header>
                <div class="card-header">
                  <el-button-group v-if="isProjectUser">
                    <el-popconfirm
                      :title="$t('logs.validate_locha_confirm', { n: getRapprochementsCount(loCha) })"
                      :confirm-button-text="$t('logs.validate_selection_confirm_ok')"
                      :cancel-button-text="$t('logs.validate_selection_confirm_cancel')"
                      confirm-button-type="success"
                      width="260"
                      @confirm="handleAccept([loCha.metadata.locha_id])"
                    >
                      <template #reference>
                        <el-button type="success">
                          ✓ {{ $t('logs.validate_locha') }}
                        </el-button>
                      </template>
                    </el-popconfirm>
                  </el-button-group>
                  <strong class="object-count">
                    {{ $t('logs.rapprochements_count', { n: getRapprochementsCount(loCha) }) }}
                  </strong>
                </div>
              </template>
              <LoCha :id="String(loCha.metadata.locha_id)" :data="adaptedLoChaData.get(loCha.metadata.locha_id)!" :map-style-url="config.public.mapStyleUrl as string" :map-locale="mapLocale" :hash="route.hash">
                <template v-if="isProjectUser" #header-start-end="{ index: groupIndex }">
                  <el-popconfirm
                    :title="$t('logs.validate_group_confirm')"
                    :confirm-button-text="$t('logs.validate_selection_confirm_ok')"
                    :cancel-button-text="$t('logs.validate_selection_confirm_cancel')"
                    confirm-button-type="success"
                    width="200"
                    @confirm="handleAcceptGroup(loCha, groupIndex)"
                  >
                    <template #reference>
                      <el-button-group>
                        <el-button
                          type="success"
                          :loading="pendingAcceptGroupKeys.has(`${loCha.metadata.locha_id}-${groupIndex}`)"
                          :disabled="pendingAcceptIds.has(loCha.metadata.locha_id)"
                        >
                          ✓
                        </el-button>
                      </el-button-group>
                    </template>
                  </el-popconfirm>
                </template>
                <template #object-header="{ feature, index: groupIndex }">
                  <template v-for="(featureLinks, _fl) in [getFeatureLinks(loCha, feature, groupIndex)]" :key="_fl">
                    <template v-if="featureLinks.length > 1 && feature.properties.is_after">
                      <template v-for="(firstLink, _fl2) in [featureLinks[0]]" :key="_fl2">
                        <DiffLinkHeader
                          v-if="firstLink"
                          :before="getBeforeFeature(loCha, firstLink)"
                          :after="feature"
                        />
                      </template>
                    </template>
                  </template>
                </template>
                <template #object-detail="{ feature, index: groupIndex }">
                  <template v-for="(featureLinks, _fl) in [getFeatureLinks(loCha, feature, groupIndex)]" :key="_fl">
                    <template v-for="(link, i) in featureLinks" :key="i">
                      <template v-if="feature.properties.is_after">
                        <template v-for="(before, _) in [getBeforeFeature(loCha, link)]" :key="_">
                          <DiffLinkHeader
                            v-if="featureLinks.length > 1 && i > 0"
                            :before="before"
                            :after="feature"
                          />
                          <div v-if="link.diff_attribs && Object.keys(link.diff_attribs).length" class="diff-section diff-section--centered diff-section--attribs">
                            <AttribsDiff :diff="link.diff_attribs" :validator-descriptions="validatorDescriptions" />
                          </div>
                          <div class="diff-section">
                            <TagsDiff
                              v-if="!feature.properties.deleted"
                              :diff="link.diff_tags"
                              :src="before?.properties"
                              :dst="feature.properties"
                              :validator-descriptions="validatorDescriptions"
                            />
                          </div>
                        </template>
                      </template>
                      <template v-else-if="feature.properties.is_new">
                        <div v-if="link.diff_attribs && Object.keys(link.diff_attribs).length" class="diff-section diff-section--centered diff-section--attribs">
                          <AttribsDiff :diff="link.diff_attribs" :validator-descriptions="validatorDescriptions" />
                        </div>
                        <TagsDiff
                          :diff="link.diff_tags"
                          :dst="feature.properties"
                          :validator-descriptions="validatorDescriptions"
                        />
                      </template>
                      <template v-else>
                        <TagsDiff
                          :src="feature.properties"
                        />
                      </template>
                    </template>
                  </template>
                </template>
                <template #content-start="{ index: groupIndex }">
                  <template v-for="(changesets, i) in [getGroupChangesets(loCha, groupIndex)]" :key="i">
                    <Changesets v-if="changesets.length" :changesets="changesets" />
                  </template>
                </template>
                <template #header-center="{ index: groupIndex }">
                  <el-tag
                    v-for="userGroup in uniq((loCha.metadata.links[groupIndex] ?? [] as ClearanceApiLink[]).flatMap((link) => link.matches.flatMap((m: ClearanceMatch) => m.user_groups)))"
                    :key="userGroup"
                    size="small"
                    type="primary"
                    class="match-tag match-tag--group"
                  >
                    🗺️ {{ useI18nHash(data?.project.user_groups[userGroup]?.title) ?? userGroup }}
                  </el-tag>
                  <el-tag
                    v-for="match in uniqMatches((loCha.metadata.links[groupIndex] ?? []) as ClearanceApiLink[])"
                    :key="match.selectors.join(';')"
                    size="small"
                    type="warning"
                    class="match-tag match-tag--selector"
                  >
                    🏷️ {{ match.selectors.join(' ') }}
                  </el-tag>
                </template>
              </LoCha>
            </el-card>
          </el-space>
          <div v-if="hasMore" ref="sentinel" class="sentinel" />
        </template>
        <el-empty
          v-else-if="data.loChas.length"
          :description="$t('logs.no_results')"
        />
        <el-empty
          v-else
          :description="$t('logs.no_data')"
        />
      </div>
    </el-container>
  </el-main>
</template>

<style scoped>
.el-main {
  padding: 0;
}

.context-bar-placeholder {
  min-height: 48px;
  flex-shrink: 0;
  border-bottom: 1px solid var(--el-border-color-lighter);
}

.filter-bar {
  display: flex;
  align-items: center;
  gap: 8px;
  padding-bottom: 8px;
  margin-bottom: 8px;
  border-bottom: 1px solid var(--el-border-color-lighter);
  flex-wrap: wrap;
}

.locha-list {
  padding: 0.75rem 1.25rem;
}

.card-header {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  padding: 0.5rem 1rem;
}

:deep(.header-center) {
  text-align: center;
}

:deep(.group-header .header-center .el-tag) {
  transition: none !important;
  animation: none !important;
  font-size: 16px;
}

:deep(.group-header .header-center .match-tag--group) {
  background-color: #ecf5ff !important;
  border-color: #a0cfff !important;
  color: #0d5aa7 !important;
}

:deep(.group-header .header-center .match-tag--selector) {
  background-color: #fdf6ec !important;
  border-color: #f3d19e !important;
  color: #8a5a00 !important;
}

:deep(.locha-object h3),
:deep(.locha-object p) {
  margin: 0;
}

.locha-card {
  --el-card-bg-color: #ffffff;
}

.locha-card :deep(.el-card__header) {
  background: var(--el-color-primary-light-9);
  border-bottom: none;
}

.locha-card--multi {
  border: 1px solid var(--el-color-primary-light-5);
  border-left: 4px solid var(--el-color-primary);
  --el-card-bg-color: var(--el-color-primary-light-9);
}

.locha-card--pending {
  opacity: 0.4;
  pointer-events: none;
}

.locha-card :deep(.locha) {
  padding-top: 0;
}

.sentinel {
  min-height: 1px;
}

.diff-section {
  margin-top: 0.5rem;
  padding-top: 0.5rem;
  border-top: 1px solid #e4e7ed;
}

.diff-section--centered {
  text-align: center;
}

.diff-section--attribs {
  background-color: #fef3c7;
  border-radius: 4px;
  padding: 0.5rem;
  border-top: none;
}
</style>
