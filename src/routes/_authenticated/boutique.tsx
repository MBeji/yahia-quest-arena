import { createFileRoute } from "@tanstack/react-router";
import { lazy, Suspense } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { getDashboard, getDashboardSecondary } from "@/features/dashboard";
import { purchaseShopItem, equipCosmetic, activateInventoryItem } from "@/features/shop";
import { Sparkles } from "lucide-react";
import { PageShell } from "@/components/ui/page-shell";
import { BackLink } from "@/components/ui/back-link";
import { LoadingState } from "@/components/ui/loading-state";
import { LoadError } from "@/components/ui/load-error";
import { useI18n } from "@/lib/i18n";
import { attributeLabel } from "@/lib/i18n/attributes";
import { useSound } from "@/lib/sound";
import { trackProductEvent } from "@/shared/lib/product-events";
import { pageTitle } from "@/lib/i18n/head";
import { localizeShopItem } from "@/shared/lib/shop-item-locale";
import { translatedError } from "@/shared/lib/error-message";

// Radar + inventory and the badges/shop grids are lazy — heavy (recharts / many
// cards). They used to live at the very bottom of the dashboard; étude 15 lot 6
// (D-5 / Q-4) moves them to this dedicated route so the dashboard stays a tight QG.
const DashboardRadarInventory = lazy(() =>
  import("@/features/dashboard/components/dashboard-radar-inventory").then((mod) => ({
    default: mod.DashboardRadarInventory,
  })),
);
const DashboardBadgesShop = lazy(() =>
  import("@/features/dashboard/components/dashboard-badges-shop").then((mod) => ({
    default: mod.DashboardBadgesShop,
  })),
);

export const Route = createFileRoute("/_authenticated/boutique")({
  head: () => ({ meta: [{ title: pageTitle((t) => t.dashboard.shopTitle) }] }),
  component: BoutiquePage,
});

function BoutiquePage() {
  const { t, locale } = useI18n();
  const { play } = useSound();
  const queryClient = useQueryClient();
  const fetchDashboard = useServerFn(getDashboard);
  const fetchSecondary = useServerFn(getDashboardSecondary);
  const purchaseItem = useServerFn(purchaseShopItem);
  const equipItem = useServerFn(equipCosmetic);
  const activateItem = useServerFn(activateInventoryItem);

  // Primary carries the profile (coins, avatar) + subjects/stats for the radar;
  // secondary carries badges/inventory/shop. Same two reads the dashboard did.
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ["dashboard"],
    queryFn: () => fetchDashboard(),
  });
  const { data: secondary } = useQuery({
    queryKey: ["dashboard", "secondary"],
    queryFn: () => fetchSecondary(),
  });
  // Les articles dans la langue de l'élève (repli : français). Les RPC d'achat,
  // d'équipement et d'activation renvoient le nom français : le toast reprend le nom
  // localisé par le code de l'article.
  const shopItems = (secondary?.shopItems ?? []).map((item) => localizeShopItem(item, locale));
  const inventory = (secondary?.inventory ?? []).map((item) => localizeShopItem(item, locale));
  const itemName = (code: string, fallback: string): string =>
    shopItems.find((item) => item.code === code)?.name ??
    inventory.find((item) => item.code === code)?.name ??
    fallback;

  const purchaseMutation = useMutation({
    mutationFn: (payload: { itemCode: string }) => purchaseItem({ data: payload }),
    onSuccess: (res, vars) => {
      play("purchase");
      // é31 lot 1 — le seul PUITS de pièces mesurable côté produit (é09 suit le
      // ratio en base ; ici on voit ce que l'élève choisit, et quand).
      trackProductEvent("shop_purchase", { item_code: vars.itemCode });
      toast.success(
        t.dashboard.purchaseSuccess.replace(
          "{name}",
          itemName(vars.itemCode, res.purchasedItemName),
        ),
      );
      queryClient.invalidateQueries({ queryKey: ["dashboard"] });
    },
    onError: (error) =>
      toast.error(
        translatedError(error, { ...t.errors, errorFallback: t.dashboard.purchaseFailed }),
      ),
  });
  const equipMutation = useMutation({
    // é31 lot 7 — `equip_cosmetic` sert les trois emplacements ; équiper un cadre
    // ne déséquipe pas l'avatar.
    mutationFn: (payload: { itemCode: string }) => equipItem({ data: payload }),
    onSuccess: (res) => {
      play("unlock");
      toast.success(
        t.dashboard.equipSuccess.replace("{name}", itemName(res.itemCode, res.itemName)),
      );
      queryClient.invalidateQueries({ queryKey: ["dashboard"] });
    },
    onError: (error) =>
      toast.error(translatedError(error, { ...t.errors, errorFallback: t.dashboard.equipFailed })),
  });
  const activateMutation = useMutation({
    mutationFn: (payload: { itemCode: string }) => activateItem({ data: payload }),
    onSuccess: (res) => {
      const template =
        res.slot === "passive" ? t.dashboard.itemArmedPassive : t.dashboard.itemArmedQuest;
      toast.success(template.replace("{name}", itemName(res.itemCode, res.itemName)));
      queryClient.invalidateQueries({ queryKey: ["dashboard"] });
    },
    onError: (error) =>
      toast.error(
        translatedError(error, { ...t.errors, errorFallback: t.dashboard.activationFailed }),
      ),
  });

  // Un échec — ou une réponse sans profil — n'est pas un chargement : l'indicateur
  // tournait sans fin, sans rien dire ni rien proposer.
  if (isError || (data && !data.profile)) {
    return (
      <LoadError title={t.dashboard.failedLoad} onRetry={() => refetch()}>
        <BackLink to="/dashboard" className="mb-0">
          {t.common.backToHall}
        </BackLink>
      </LoadError>
    );
  }

  if (isLoading || !data?.profile) {
    return <LoadingState label={t.common.loading} className="min-h-[60dvh]" />;
  }

  const { profile, subjects, stats } = data;
  const radarData = subjects.map((s) => ({
    subject: attributeLabel(t, s.attribute),
    value: Math.round(stats[s.id]?.avg ?? 0),
  }));
  const badgeCollection = secondary?.badgeCollection ?? [];

  return (
    <PageShell width="wide" className="py-8">
      <BackLink to="/dashboard">{t.layout.heroesHall}</BackLink>
      <header className="mb-6 mt-3 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-3xl font-bold sm:text-4xl">
            {t.dashboard.boutiqueTitle}
          </h1>
          <p className="mt-2 text-muted-foreground">{t.dashboard.boutiqueSubtitle}</p>
        </div>
        {/* Your spendable balance — visible where you spend it (the shop never
            showed it before). Same testid the dashboard hero chip used, so the
            shop e2e reads the balance here after the shop moved (lot 6). */}
        <div
          data-testid="stat-coins"
          className="inline-flex items-center gap-2 rounded-full border border-[color:var(--gold)]/30 bg-[color:var(--gold)]/10 px-4 py-2 font-display text-lg font-bold text-[color:var(--gold)]"
        >
          <Sparkles className="h-5 w-5" />
          {(profile.yahia_coins ?? 0).toLocaleString()} {t.quest.coinsLabel}
        </div>
      </header>

      <Suspense fallback={<LoadingState label={t.common.loading} className="py-8" />}>
        <div className="space-y-8">
          <DashboardRadarInventory
            radarData={radarData}
            inventory={inventory}
            avatarSlug={profile.avatar_slug}
            displayName={profile.display_name}
            isActivatePending={activateMutation.isPending}
            onActivate={(itemCode) => activateMutation.mutate({ itemCode })}
          />
          <DashboardBadgesShop
            seals={secondary?.seals ?? []}
            collection={badgeCollection}
            shopItems={shopItems}
            availableCoins={profile.yahia_coins ?? 0}
            isPurchasePending={purchaseMutation.isPending}
            isEquipPending={equipMutation.isPending}
            isActivatePending={activateMutation.isPending}
            onPurchase={(itemCode) => purchaseMutation.mutate({ itemCode })}
            onEquip={(itemCode) => equipMutation.mutate({ itemCode })}
            onActivate={(itemCode) => activateMutation.mutate({ itemCode })}
          />
        </div>
      </Suspense>
    </PageShell>
  );
}
