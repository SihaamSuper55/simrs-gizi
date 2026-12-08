import { toast } from 'sonner';

export async function runOnlineAction(action, onSuccess) {
  try {
    const value = await action();
    onSuccess?.(value);
    return { ok: true, value };
  } catch (error) {
    toast.error('Perubahan tidak tersimpan ke database', {
      description: error instanceof Error ? error.message : 'Terjadi kesalahan saat menyimpan.',
      duration: 6000,
    });
    return { ok: false, value: undefined };
  }
}
