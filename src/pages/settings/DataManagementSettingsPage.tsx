import { useRouter } from 'expo-router';
import { AlertTriangle, Check, Database, Lock, RotateCcw, Share2, Trash2, X } from '@/shared/ui/icons';
import React, { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import { useHydroTempoStore } from '@/app/store/useHydroTempoStore';
import { useShallow } from 'zustand/react/shallow';
import { getLocalDataStats } from '@/features/backup-restore-data/local';
import { loadBackupModule } from '@/features/backup-restore-data/lazy';
import { useFormat } from '@/shared/lib/useFormat';
import { useTheme } from '@/shared/theme/ThemeContext';
import { withAlpha } from '@/shared/theme/tokens';
import { radius } from '@/shared/theme/scale';
import { Button, Card, ConfirmSheet, Group, Header, IconButton, Row, Screen, Section, Tile, Txt, useIsland } from '@/shared/ui/kit';
import { readAt } from '@/shared/lib/readAt';

type Danger = 'settings' | 'history' | 'all' | 'restore';

/** Data & backup: backup status first, other options, what lives on the device, and a danger zone with confirmations. */
export function DataManagementSettingsPage() {
  const { t } = useTranslation();
  const router = useRouter();
  const { tokens } = useTheme();
  const c = tokens.c;
  const f = useFormat();
  const island = useIsland();
  const { settings, dataRevision, refreshAll, reconcileNotificationsNow, resetSettingsToDefault, clearHistoryOnly, factoryResetAll } = useHydroTempoStore(
    useShallow((s) => ({
      settings: s.settings,
      dataRevision: s.dataRevision,
      refreshAll: s.refreshAll,
      reconcileNotificationsNow: s.reconcileNotificationsNow,
      resetSettingsToDefault: s.resetSettingsToDefault,
      clearHistoryOnly: s.clearHistoryOnly,
      factoryResetAll: s.factoryResetAll,
    })),
  );
  const [confirm, setConfirm] = useState<Danger | null>(null);
  const [error, setError] = useState<string | null>(null);
  const stats = useMemo(() => {
    return readAt(dataRevision, () => {
      try {
        return getLocalDataStats();
      } catch {
        return { logs: 0, sessions: 0, workouts: 0 };
      }
    });
  }, [dataRevision]);
  const never = !settings.lastBackupAt;
  const danger = (icon: typeof Trash2) => ({
    icon,
    bg: c.dangerSoft,
    fg: c.danger,
  });

  const run = async (d: Danger) => {
    if (d === 'settings') {
      await resetSettingsToDefault();
      island.show({
        title: t('ui.settings.data.doneSettings'),
        tone: 'success',
      });
    } else if (d === 'history') {
      await clearHistoryOnly();
      island.show({
        title: t('ui.settings.data.doneHistory'),
        tone: 'neutral',
        icon: Trash2,
      });
    } else if (d === 'all') {
      await factoryResetAll();
      router.replace('/onboarding');
    } else {
      const res = await (await loadBackupModule()).pickAndImportBackupFile();
      if (!res) return;
      if (res.ok) {
        refreshAll();
        await reconcileNotificationsNow();
        setError(null);
        island.show({
          title: t('settings.data.backupRestoredSuccess'),
          tone: 'success',
        });
      } else setError(res.reason);
    }
  };

  return (
    <>
      <Screen testID="settings-data-screen">
        <Header title={t('ui.settings.pages.data')} back />
        {error ? (
          <Card
            style={{
              flexDirection: 'row',
              gap: 12,
              borderLeftWidth: 3,
              borderLeftColor: c.danger,
              marginBottom: 10,
            }}
          >
            <AlertTriangle size={20} color={c.danger} strokeWidth={2} />
            <View style={{ flex: 1, minWidth: 0 }}>
              <Txt variant="calloutStrong">{t('ui.settings.data.invalidTitle')}</Txt>
              <Txt variant="footnote" tone="secondary" oneLine={false} style={{ marginTop: 2 }}>
                {t('ui.settings.data.invalidBody', { reason: error })}
              </Txt>
            </View>
            <IconButton icon={X} size={16} dim={32} label={t('common.close')} onPress={() => setError(null)} />
          </Card>
        ) : null}
        <Card>
          <View style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}>
            <Tile
              icon={never ? AlertTriangle : Check}
              bg={never ? withAlpha(c.warning, 0.16) : c.workoutSoft}
              fg={never ? c.warning : c.success}
              size={44}
              iconSize={22}
              r={12}
            />
            <View style={{ flex: 1, minWidth: 0 }}>
              <Txt variant="headline">{never ? t('ui.settings.data.noBackup') : t('ui.settings.data.upToDate')}</Txt>
              <Txt variant="footnote" tone="secondary">
                {never
                  ? t('ui.settings.data.onlyHere')
                  : t('ui.settings.data.last', {
                      date: `${f.shortDate(new Date(settings.lastBackupAt!))}, ${f.time(new Date(settings.lastBackupAt!))}`,
                    })}
              </Txt>
            </View>
          </View>
          <View style={{ marginTop: 14 }}>
            <Button
              label={t('ui.settings.data.exportNow')}
              icon={Share2}
              block
              onPress={async () => {
                await (await loadBackupModule()).exportFullBackupFile();
                refreshAll();
              }}
            />
          </View>
          <Txt variant="caption" tone="tertiary" style={{ textAlign: 'center', marginTop: 8 }}>
            {t('ui.settings.data.verified')}
          </Txt>
        </Card>

        <Section title={t('ui.settings.data.other')}>
          <Group>
            <Row
              tile={{ icon: Database, bg: c.sunken, fg: c.text2 }}
              title={t('ui.settings.data.restore')}
              sub={t('ui.settings.data.restoreSub')}
              chevron
              onPress={() => setConfirm('restore')}
            />
            <Row
              tile={{ icon: Share2, bg: c.sunken, fg: c.text2 }}
              title={t('ui.settings.data.csv')}
              sub={t('ui.settings.data.csvSub')}
              chevron
              onPress={() => void loadBackupModule().then((m) => m.exportHistoryCsvFile())}
            />
          </Group>
        </Section>

        <Section title={t('ui.settings.data.onDevice')}>
          {/* Three equal stat tiles + a quiet offline footer: no hairline, so nothing starts or ends mid-card. */}
          <View
            style={{
              backgroundColor: c.surface,
              borderRadius: radius.l,
              padding: 12,
              gap: 12,
            }}
          >
            <View style={{ flexDirection: 'row', gap: 8 }}>
              {[
                [stats.logs, t('ui.settings.data.records')],
                [stats.sessions, t('ui.settings.data.sessions')],
                [stats.workouts, t('ui.settings.data.workouts')],
              ].map(([v, l]) => (
                <View
                  key={String(l)}
                  accessible
                  accessibilityLabel={`${String(v)} ${String(l)}`}
                  style={{
                    flex: 1,
                    backgroundColor: c.sunken,
                    borderRadius: radius.m,
                    paddingVertical: 12,
                    paddingHorizontal: 12,
                    gap: 2,
                  }}
                >
                  <Txt num style={{ fontSize: 24, fontWeight: '700', color: c.text }}>
                    {String(v)}
                  </Txt>
                  <Txt variant="footnote" tone="secondary">
                    {String(l)}
                  </Txt>
                </View>
              ))}
            </View>
            <View
              accessible
              style={{
                flexDirection: 'row',
                alignItems: 'flex-start',
                gap: 10,
                paddingHorizontal: 4,
                paddingBottom: 2,
              }}
            >
              <Lock size={16} color={c.success} strokeWidth={2.2} style={{ marginTop: 1 }} />
              <Txt variant="footnote" tone="secondary" oneLine={false} style={{ flex: 1 }}>
                <Txt variant="footnoteStrong">{t('ui.settings.data.offline')}</Txt>
                {` · ${t('ui.settings.data.offlineSub')}`}
              </Txt>
            </View>
          </View>
        </Section>

        <Section title={t('ui.settings.data.danger')}>
          <Group>
            <Row
              tile={danger(RotateCcw)}
              danger
              title={t('ui.settings.data.resetSettings')}
              sub={t('ui.settings.data.resetSettingsSub')}
              onPress={() => setConfirm('settings')}
            />
            <Row
              tile={danger(Trash2)}
              danger
              title={t('ui.settings.data.eraseHistory')}
              sub={t('ui.settings.data.eraseHistorySub')}
              onPress={() => setConfirm('history')}
            />
            <Row
              tile={danger(AlertTriangle)}
              danger
              title={t('ui.settings.data.eraseAll')}
              sub={t('ui.settings.data.eraseAllSub')}
              onPress={() => setConfirm('all')}
            />
          </Group>
        </Section>
      </Screen>
      <ConfirmSheet
        visible={!!confirm}
        onClose={() => setConfirm(null)}
        icon={confirm === 'restore' ? Database : confirm === 'settings' ? RotateCcw : Trash2}
        tone={confirm === 'restore' ? 'neutral' : 'danger'}
        title={confirm ? t(`ui.settings.data.confirm.${confirm}.title`) : ''}
        body={confirm ? t(`ui.settings.data.confirm.${confirm}.body`) : ''}
        confirmLabel={confirm ? t(`ui.settings.data.confirm.${confirm}.action`) : ''}
        onConfirm={() => confirm && void run(confirm)}
      />
    </>
  );
}
