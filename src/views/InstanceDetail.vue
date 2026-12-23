<script setup lang="ts">
import type { CurrencyCode } from '@/utils/financeHelper'
import { Icon } from '@iconify/vue'
import { computed, defineAsyncComponent, onMounted, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { CardX } from '@/components/ui/card-x'
import { Empty } from '@/components/ui/empty'
import { useBackgroundSurface } from '@/composables/useBackgroundSurface'
import { useNodeFormatters } from '@/composables/useNodeFormatters'
import { useAppStore } from '@/stores/app'
import { useNodesStore } from '@/stores/nodes'
import * as financeHelper from '@/utils/financeHelper'
import { formatDateTime } from '@/utils/helper'
import { message } from '@/utils/message'
import { formatOfflineTime, getTrafficBase, getTrafficUsed } from '@/utils/nodeHelpers'
import { getOSImage, getOSName } from '@/utils/osImageHelper'
import { getFlagSrc, getRegionDisplayName } from '@/utils/regionHelper'
import { getBillingCycleText, getExpireText, getExpireTextClass } from '@/utils/tagHelper'

const LoadChart = defineAsyncComponent(() => import('@/components/LoadChart.vue'))
const PingChart = defineAsyncComponent(() => import('@/components/PingChart.vue'))

const route = useRoute()
const router = useRouter()

const appStore = useAppStore()
const { pickSurfaceClass } = useBackgroundSurface()
const nodesStore = useNodesStore()
const { formatBytes, formatBytesPerSecond, formatUptime } = useNodeFormatters()
const exchangeRates = ref(financeHelper.DEFAULT_EXCHANGE_RATES)
const financeBaseCurrency = ref<CurrencyCode>('CNY')

onMounted(async () => {
  window.scrollTo({ top: 0, behavior: 'instant' })
  financeBaseCurrency.value = financeHelper.getStoredFinanceCurrency()

  const { rates } = await financeHelper.getDailyExchangeRates()
  exchangeRates.value = rates
})

const data = computed(() => nodesStore.nodes.find(node => node.uuid === route.params.id))

interface InfoItem {
  label: string
  value: string | undefined
  icon?: string
}

interface MetricCard {
  label: string
  value: string
  unit?: string
  icon: string
  valueClass?: string
}

const EXPIRES_IN_SUFFIX_REGEX = /^(\d+)\s*(天|days?)$/i
const CURRENCY_SUFFIX_REGEX = /^(\S.*\S)\s+([A-Z]{3})$/

function formatFinanceMetricValue(amountCNY: number, currency: CurrencyCode): string {
  const targetRate = exchangeRates.value[currency] || 1
  const formattedValue = financeHelper.formatFinanceAmount(amountCNY * targetRate, currency)
  return `${formattedValue.symbol}${formattedValue.value} ${formattedValue.currency}`
}

function splitMetricValue(value: string): { value: string, unit?: string } {
  const cycleIndex = value.indexOf(' / ')
  if (cycleIndex > -1) {
    return {
      value: value.slice(0, cycleIndex),
      unit: value.slice(cycleIndex),
    }
  }

  const expiresInMatch = value.match(EXPIRES_IN_SUFFIX_REGEX)
  if (expiresInMatch) {
    return {
      value: expiresInMatch[1] ?? value,
      unit: expiresInMatch[2] ?? undefined,
    }
  }

  const currencyMatch = value.match(CURRENCY_SUFFIX_REGEX)
  if (currencyMatch) {
    return {
      value: currencyMatch[1] ?? value,
      unit: currencyMatch[2] ?? undefined,
    }
  }

  return { value }
}

const nodePriceText = computed(() => {
  if (!data.value)
    return '-'

  const priceCNY = financeHelper.calculateValueCNY(data.value, exchangeRates.value)
  if (priceCNY <= 0)
    return formatFinanceMetricValue(0, financeBaseCurrency.value)

  return `${formatFinanceMetricValue(priceCNY, financeBaseCurrency.value)} / ${getBillingCycleText(data.value.billing_cycle, appStore.lang)}`
})

const monthlyAverageCostText = computed(() => {
  if (!data.value)
    return '-'

  if (Number(data.value.billing_cycle) <= 0)
    return appStore.lang === 'zh-CN' ? '不适用' : 'N/A'

  const monthlyAverageCost = financeHelper.calculateMonthlyAverageCostCNY(data.value, exchangeRates.value)
  return `${formatFinanceMetricValue(monthlyAverageCost, financeBaseCurrency.value)} / 月`
})

const remainingTimeText = computed(() => {
  if (!data.value?.expired_at)
    return '-'

  return getExpireText(data.value.expired_at, appStore.lang)
})

const remainingValueText = computed(() => {
  if (!data.value)
    return '-'

  const remainingValueCNY = financeHelper.calculateRemainingValueCNY(data.value, exchangeRates.value)
  return formatFinanceMetricValue(remainingValueCNY, financeBaseCurrency.value)
})

const remainingTimeValueClass = computed(() => {
  if (!data.value?.expired_at)
    return ''

  return getExpireTextClass(data.value.expired_at)
})

const metricCards = computed<MetricCard[]>(() => {
  if (!data.value)
    return []

  const nodePrice = splitMetricValue(nodePriceText.value)
  const monthlyAverageCost = splitMetricValue(monthlyAverageCostText.value)
  const remainingTime = splitMetricValue(remainingTimeText.value)
  const remainingValue = splitMetricValue(remainingValueText.value)

  return [
    {
      label: '节点价格',
      value: nodePrice.value,
      unit: nodePrice.unit,
      icon: 'tabler:cash',
    },
    {
      label: '月均支出',
      value: monthlyAverageCost.value,
      unit: monthlyAverageCost.unit,
      icon: 'tabler:receipt-2',
    },
    {
      label: '剩余时间',
      value: remainingTime.value,
      unit: remainingTime.unit,
      icon: 'tabler:calendar-dollar',
      valueClass: remainingTimeValueClass.value,
    },
    {
      label: '剩余价值',
      value: remainingValue.value,
      unit: remainingValue.unit,
      icon: 'tabler:coins',
    },
  ]
})

const hardwareInfo = computed<InfoItem[]>(() => [
  { label: 'CPU', value: data.value ? `${data.value.cpu_name} (x${data.value.cpu_cores})` : '-', icon: 'icon-park-outline:cpu' },
  { label: '架构', value: data.value?.arch ?? '-', icon: 'icon-park-outline:application-two' },
  { label: '虚拟化', value: data.value?.virtualization ?? '-', icon: 'icon-park-outline:server' },
  { label: 'GPU', value: data.value?.gpu_name || '-', icon: 'icon-park-outline:video-one' },
])

const systemInfo = computed<InfoItem[]>(() => [
  { label: '操作系统', value: data.value?.os ?? '-', icon: 'icon-park-outline:computer' },
  { label: '内核版本', value: data.value?.kernel_version ?? '-', icon: 'icon-park-outline:code' },
  {
    label: '系统负载',
    value: data.value && (data.value.load != null || data.value.load5 != null || data.value.load15 != null)
      ? `${(data.value.load ?? 0).toFixed(2)}, ${(data.value.load5 ?? 0).toFixed(2)}, ${(data.value.load15 ?? 0).toFixed(2)}`
      : '-',
    icon: 'icon-park-outline:chart-line',
  },
  { label: '运行时间', value: formatUptime(data.value?.uptime ?? 0, 'minute'), icon: 'icon-park-outline:timer' },
  { label: '最后上报', value: formatDateTime(data.value?.time), icon: 'icon-park-outline:time' },
])

const storageInfo = computed<InfoItem[]>(() => {
  const swapUsed = data.value?.swap ?? 0
  const swapTotal = data.value?.swap_total ?? 0
  const swapValue = swapTotal > 0 || swapUsed > 0
    ? `${formatBytes(swapUsed)} / ${formatBytes(swapTotal)}`
    : formatBytes(0)

  return [
    { label: '内存', value: formatBytes(data.value?.mem_total ?? 0), icon: 'icon-park-outline:memory' },
    { label: '内存交换', value: swapValue, icon: 'icon-park-outline:switch' },
    { label: '硬盘', value: formatBytes(data.value?.disk_total ?? 0), icon: 'icon-park-outline:hard-disk' },
  ]
})

const trafficUsed = computed(() => {
  if (!data.value)
    return 0
  return getTrafficUsed(data.value)
})

const trafficBase = computed<1000 | 1024>(() => data.value ? getTrafficBase(data.value) : 1024)

const hasTrafficLimit = computed(() => (data.value?.traffic_limit ?? 0) > 0)

const trafficUsedPercentage = computed(() => {
  const trafficLimit = data.value?.traffic_limit ?? 0
  if (trafficLimit <= 0)
    return 0

  return Math.min((trafficUsed.value / trafficLimit) * 100, 100)
})

const trafficUsageText = computed(() => {
  if (!hasTrafficLimit.value)
    return '无限流量'

  return `${formatBytes(trafficUsed.value, trafficBase.value)} / ${formatBytes(data.value?.traffic_limit ?? 0, trafficBase.value)}`
})

async function copyText(text?: string, label: string = '内容') {
  if (!text)
    return
  try {
    await navigator.clipboard.writeText(text)
    message.success(`${label}已复制到剪贴板`)
  }
  catch {
    message.error('复制失败')
  }
}

const trafficProgressStyle = computed(() => ({
  width: `${trafficUsedPercentage.value}%`,
}))
</script>

<template>
  <div class="instance-detail space-y-4">
    <div v-if="!data" class="p-4">
      <CardX
        class="border-none transition-all rounded-md"
        :class="pickSurfaceClass('bg-background/60 hover:bg-background', 'bg-background/50 hover:bg-background backdrop-blur-xs')"
      >
        <Empty description="节点不存在或已被删除">
          <template #extra>
            <Button @click="router.push('/')">
              返回首页
            </Button>
          </template>
        </Empty>
      </CardX>
    </div>

    <template v-else>
      <div class="px-4 flex gap-4 items-center">
        <Button variant="ghost" size="icon-sm" class="bg-background/50 hover:bg-background" @click="router.push('/')">
          <Icon icon="tabler:arrow-left" :width="16" :height="16" />
        </Button>
        <div class="text-lg font-bold flex gap-2 items-center">
          <img
            :src="getFlagSrc(data.region)" :alt="getRegionDisplayName(data.region)"
            class="size-6"
          >
          <span>{{ data.name }}</span>
        </div>
        <Badge :variant="data.online ? 'default' : 'destructive'" class="text-xs !rounded">
          {{ data.online ? '在线' : formatOfflineTime(data) }}
        </Badge>
      </div>

      <div v-if="data.public_remark" class="px-4 text-sm text-muted-foreground -mt-2">
        {{ data.public_remark }}
      </div>

      <div class="px-4 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <CardX
          v-for="item in metricCards" :key="item.label" hoverable size="small"
          class="group h-full border-none transition-all rounded-md"
          :class="pickSurfaceClass('bg-background/60 hover:bg-background', 'bg-background/50 hover:bg-background backdrop-blur-xs')"
          content-class="h-full !p-3"
        >
          <div class="flex h-full min-h-10 md:min-h-18 flex-col justify-between gap-3">
            <div class="flex items-center justify-between gap-2">
              <span class="text-xs font-medium tracking-wider text-muted-foreground">{{ item.label }}</span>
              <Icon
                :icon="item.icon" :width="20" :height="20"
                class="text-slate-500/25 transition-colors group-hover:text-slate-500"
              />
            </div>
            <div class="min-w-0 space-y-1">
              <div
                class="flex min-w-0 items-baseline gap-1 truncate font-semibold leading-none"
                :class="item.valueClass"
              >
                <span class="truncate text-base sm:text-2xl">{{ item.value }}</span>
                <span v-if="item.unit" class="shrink-0 text-[11px] font-medium text-muted-foreground sm:text-xs">
                  {{ item.unit }}
                </span>
              </div>
            </div>
          </div>
        </CardX>
      </div>

      <div class="px-4 gap-4 grid grid-cols-1 lg:grid-cols-2">
        <CardX
          title="硬件信息" size="small"
          class="group h-full border-none transition-all rounded-md"
          :class="pickSurfaceClass('bg-background/60 hover:bg-background', 'bg-background/50 hover:bg-background backdrop-blur-xs')"
        >
          <div class="gap-3 grid grid-cols-3">
            <div
              v-for="(item, index) in hardwareInfo" :key="item.label"
              class="min-w-0 flex flex-col gap-1 rounded-sm bg-slate-500/5 p-2" :class="!index && 'col-span-3'"
            >
              <div class="flex gap-1 items-center text-muted-foreground">
                <Icon v-if="item.icon" :icon="item.icon" :width="14" :height="14" />
                <span class="text-xs sm:text-sm">{{ item.label }}</span>
              </div>
              <span class="text-xs sm:text-sm break-all">{{ item.value }}</span>
            </div>
          </div>
        </CardX>

        <CardX
          title="系统信息" size="small"
          class="group h-full border-none transition-all rounded-md"
          :class="pickSurfaceClass('bg-background/60 hover:bg-background', 'bg-background/50 hover:bg-background backdrop-blur-xs')"
        >
          <div class="gap-3 grid grid-cols-1 sm:grid-cols-2">
            <div
              v-for="(item, index) in systemInfo" :key="item.label"
              class="min-w-0 flex flex-col gap-1 rounded-sm bg-slate-500/5 p-2"
              :class="!index && 'sm:col-span-2'"
            >
              <div class="flex gap-1 items-center text-muted-foreground">
                <Icon v-if="item.icon" :icon="item.icon" :width="14" :height="14" />
                <span class="text-xs sm:text-sm">{{ item.label }}</span>
              </div>
              <div class="flex min-w-0 gap-2 items-center">
                <img
                  v-if="item.label === '操作系统'" :src="getOSImage(data.os)" :alt="getOSName(data.os)"
                  class="size-5 shrink-0"
                >
                <span class="text-xs sm:text-sm break-all">
                  {{ item.value }}
                </span>
              </div>
            </div>
          </div>
        </CardX>

        <CardX
          title="存储信息" size="small"
          class="group h-full border-none transition-all rounded-md"
          :class="pickSurfaceClass('bg-background/60 hover:bg-background', 'bg-background/50 hover:bg-background backdrop-blur-xs')"
        >
          <div class="gap-3 grid grid-cols-3">
            <div
              v-for="item in storageInfo" :key="item.label"
              class="min-w-0 flex flex-col gap-1 rounded-sm bg-slate-500/5 p-2"
            >
              <div class="flex gap-1 items-center text-muted-foreground">
                <Icon v-if="item.icon" :icon="item.icon" :width="14" :height="14" />
                <span class="text-xs sm:text-sm">{{ item.label }}</span>
              </div>
              <span class="text-xs sm:text-sm break-all">{{ item.value }}</span>
            </div>
          </div>
        </CardX>

        <CardX
          title="网络信息" size="small"
          class="group h-full border-none transition-all rounded-md"
          :class="pickSurfaceClass('bg-background/60 hover:bg-background', 'bg-background/50 hover:bg-background backdrop-blur-xs')"
          content-class="pt-0"
        >
          <div class="gap-3 grid grid-cols-1 sm:grid-cols-2">
            <!-- 总流量 -->
            <div class="relative min-w-0 overflow-hidden rounded-sm bg-slate-500/5 p-2">
              <div
                v-if="hasTrafficLimit"
                class="absolute inset-y-0 left-0 rounded-sm bg-primary/10 pointer-events-none transition-[width] duration-300 ease-out"
                :style="trafficProgressStyle"
              />
              <div class="relative flex flex-col gap-1.5">
                <div class="flex gap-1 items-center text-muted-foreground">
                  <Icon icon="icon-park-outline:transfer-data" :width="14" :height="14" />
                  <span class="text-xs sm:text-sm">总流量</span>
                  <div class="flex-1" />
                  <span
                    class="text-[11px] font-medium text-foreground/70 flex items-center gap-1 shrink-0"
                    title="总上传 / 总下载"
                  >
                    <span>↑ {{ formatBytes(data?.net_total_up ?? 0, trafficBase) }}</span>
                    <span class="opacity-40">·</span>
                    <span>↓ {{ formatBytes(data?.net_total_down ?? 0, trafficBase) }}</span>
                  </span>
                </div>
                <span class="text-xs sm:text-sm font-medium break-all">
                  {{ trafficUsageText }}
                </span>
              </div>
            </div>

            <!-- 网络速率 -->
            <div class="min-w-0 flex flex-col gap-1 rounded-sm bg-slate-500/5 p-2 justify-between">
              <div class="flex gap-1 items-center text-muted-foreground">
                <Icon icon="icon-park-outline:dashboard-one" :width="14" :height="14" />
                <span class="text-xs sm:text-sm">网络速率</span>
              </div>
              <span class="text-xs sm:text-sm font-medium break-all flex flex-row flex-wrap items-center gap-1.5">
                <span class="inline-flex items-center gap-0.5 text-emerald-600 dark:text-emerald-400">
                  <Icon icon="tabler:chevron-up" width="13" height="13" />
                  {{ formatBytesPerSecond(data?.net_out ?? 0) }}
                </span>
                <span class="text-muted-foreground/40">·</span>
                <span class="inline-flex items-center gap-0.5 text-sky-600 dark:text-sky-400">
                  <Icon icon="tabler:chevron-down" width="13" height="13" />
                  {{ formatBytesPerSecond(data?.net_in ?? 0) }}
                </span>
              </span>
            </div>

            <!-- IPv4 -->
            <div
              v-if="appStore.isLoggedIn && data?.ipv4"
              class="group/ip min-w-0 flex flex-col gap-1 rounded-sm bg-slate-500/5 p-2 cursor-pointer hover:bg-slate-500/10 transition-colors"
              :class="!data?.ipv6 && 'sm:col-span-2'"
              title="点击复制 IPv4"
              @click="copyText(data.ipv4, 'IPv4')"
            >
              <div class="flex gap-1 items-center text-muted-foreground">
                <Icon icon="tabler:network" :width="14" :height="14" />
                <span class="text-xs sm:text-sm">IPv4</span>
                <div class="flex-1" />
                <Icon icon="tabler:copy" width="12" height="12" class="opacity-0 group-hover/ip:opacity-60 transition-opacity" />
              </div>
              <span class="text-xs sm:text-sm break-all font-mono">
                {{ data.ipv4 }}
              </span>
            </div>

            <!-- IPv6 -->
            <div
              v-if="appStore.isLoggedIn && data?.ipv6"
              class="group/ip min-w-0 flex flex-col gap-1 rounded-sm bg-slate-500/5 p-2 cursor-pointer hover:bg-slate-500/10 transition-colors"
              :class="!data?.ipv4 && 'sm:col-span-2'"
              title="点击复制 IPv6"
              @click="copyText(data.ipv6, 'IPv6')"
            >
              <div class="flex gap-1 items-center text-muted-foreground">
                <Icon icon="tabler:network" :width="14" :height="14" />
                <span class="text-xs sm:text-sm">IPv6</span>
                <div class="flex-1" />
                <Icon icon="tabler:copy" width="12" height="12" class="opacity-0 group-hover/ip:opacity-60 transition-opacity" />
              </div>
              <span class="text-xs sm:text-sm break-all font-mono">
                {{ data.ipv6 }}
              </span>
            </div>
          </div>
        </CardX>
      </div>

      <LoadChart :uuid="data.uuid" class="px-4" />
      <PingChart :uuid="data.uuid" class="px-4" />
    </template>
  </div>
</template>
