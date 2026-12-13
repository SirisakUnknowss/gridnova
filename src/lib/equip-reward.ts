import * as api from './api';
import { useStore } from '@state/store';
import { applyTheme } from './themes';
import { applyBackground } from './backgrounds';
import type { MonthlyReward } from './monthly-catalog';

function equipPayload(reward: MonthlyReward) {
  if (reward.type === 'Theme') return { theme_id: reward.id };
  if (reward.type === 'Frame') return { frame_id: reward.id };
  return { avatar: { item_id: reward.id } };
}

export function rewardEquipped(reward: MonthlyReward): boolean {
  const equipped = useStore.getState().equipped;
  if (reward.type === 'Theme') return (equipped.theme_id ?? 'theme_classic') === reward.id;
  if (reward.type === 'Frame') return (equipped.frame_id ?? 'frame_none') === reward.id;
  return equipped.avatar.item_id === reward.id;
}

export async function equipReward(reward: MonthlyReward): Promise<void> {
  const payload = equipPayload(reward);
  const { error } = await api.equipItem(payload);
  if (error) throw error;
  if (reward.type === 'Avatar') {
    await api.updateProfile({ avatar_url: null });
    useStore.setState({ profile: { ...useStore.getState().profile, avatar_url: undefined } });
  }
  useStore.getState().setEquipped(payload);
  if (reward.type === 'Theme') {
    applyTheme(reward.id);
    applyBackground('bg_default');
  }
}
