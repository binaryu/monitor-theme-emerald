import type { ByteBase, UptimeFormat } from '@/utils/helper'
import { useAppStore } from '@/stores/app'
import { formatBytesPerSecondWithConfig, formatBytesWithConfig, formatUptimeWithFormat } from '@/utils/helper'

export function useNodeFormatters() {
  const appStore = useAppStore()

  const formatBytes = (bytes: number, base: ByteBase = 1024) =>
    formatBytesWithConfig(bytes, appStore.byteDecimals, base)
  const formatBytesPerSecond = (bytes: number) => formatBytesPerSecondWithConfig(bytes, appStore.byteDecimals)
  const formatUptime = (seconds: number, precision: UptimeFormat = 'hour') =>
    formatUptimeWithFormat(seconds, precision)

  return { formatBytes, formatBytesPerSecond, formatUptime }
}
