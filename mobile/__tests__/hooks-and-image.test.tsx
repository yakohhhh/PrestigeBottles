import { act, renderHook, waitFor } from '@testing-library/react-native';
import { invalidate, useApiQuery } from '../src/hooks/useApiQuery';
import { prepareScanImage, scanResizeTarget } from '../src/features/scan/prepare-image';

describe('useApiQuery', () => {
  it('charge, puis se recharge quand la cave change (invalidation)', async () => {
    let n = 0;
    const loader = jest.fn(async () => ++n);
    const { result } = renderHook(() => useApiQuery(loader, [], { topics: ['cellar'] }));
    expect(result.current.loading).toBe(true);
    await waitFor(() => expect(result.current.data).toBe(1));
    expect(result.current.loading).toBe(false);
    await act(async () => invalidate('cellar'));
    await waitFor(() => expect(result.current.data).toBe(2));
    // Un autre sujet ne recharge rien.
    await act(async () => invalidate('reports'));
    expect(loader).toHaveBeenCalledTimes(2);
  });

  it("garde le message d'erreur et réessaie à la demande", async () => {
    const loader = jest.fn().mockRejectedValueOnce(new Error('Serveur indisponible')).mockResolvedValueOnce('ok');
    const { result } = renderHook(() => useApiQuery(loader, []));
    await waitFor(() => expect(result.current.error).toBe('Serveur indisponible'));
    expect(result.current.loading).toBe(false);
    await act(async () => {
      await result.current.refresh();
    });
    expect(result.current).toMatchObject({ data: 'ok', error: null, refreshing: false });
  });

  it('nouveaux paramètres : recharge, et seule la dernière réponse compte', async () => {
    const resolvers: Record<string, (v: string) => void> = {};
    const { result, rerender } = renderHook(
      ({ term }: { term: string }) => useApiQuery(() => new Promise<string>((r) => (resolvers[term] = r)), [term]),
      { initialProps: { term: 'a' } },
    );
    rerender({ term: 'b' });
    expect(result.current.loading).toBe(true);
    await act(async () => resolvers.a('résultat a'));
    expect(result.current.data).toBeUndefined();
    await act(async () => resolvers.b('résultat b'));
    expect(result.current.data).toBe('résultat b');
  });

  it("désactivée : aucun appel, jamais « en chargement »", () => {
    const loader = jest.fn(async () => 1);
    const { result } = renderHook(() => useApiQuery(loader, [null], { enabled: false }));
    expect(result.current.loading).toBe(false);
    expect(loader).not.toHaveBeenCalled();
  });
});

describe('préparation de la photo (#255)', () => {
  it('ramène le grand côté à 2 000 px, garde les petites photos', () => {
    expect(scanResizeTarget(4032, 3024)).toEqual({ width: 2000 });
    expect(scanResizeTarget(3024, 4032)).toEqual({ height: 2000 });
    expect(scanResizeTarget(1600, 1200)).toBeNull();
    expect(scanResizeTarget(undefined, undefined)).toEqual({ width: 2000 });
  });

  it('produit un JPEG qualité 0,8 prêt à envoyer', async () => {
    const manipulator = jest.requireMock('expo-image-manipulator') as { __context: { resize: jest.Mock; renderAsync: jest.Mock } };
    manipulator.__context.resize.mockClear();
    const image = await prepareScanImage({ uri: 'file:///camera/p.jpg', width: 4000, height: 3000 });
    expect(image).toEqual({ uri: 'file:///cache/etiquette.jpg', mimeType: 'image/jpeg', name: 'etiquette.jpg' });
    expect(manipulator.__context.resize).toHaveBeenCalledWith({ width: 2000 });
    const rendered = await manipulator.__context.renderAsync.mock.results.at(-1)!.value;
    expect(rendered.saveAsync).toHaveBeenCalledWith({ compress: 0.8, format: 'jpeg' });
  });
});
