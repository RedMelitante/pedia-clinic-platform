import type { Metadata } from "next";

import { addHmo, addPriceItem, removeHmo, updatePriceItem } from "@/app/actions/billing";
import { ActionForm } from "@/components/action-form";
import { CheckField, Field, SelectField } from "@/components/field";
import { PageHeader } from "@/components/page-header";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { requireClinic } from "@/lib/auth";
import { PRICE_CATEGORIES } from "@/lib/billing";
import { t } from "@/lib/i18n";
import { centavosToInput, formatPesos } from "@/lib/money";
import { can } from "@/lib/roles";

export const metadata: Metadata = { title: t("billing.pricesLink") };

function CategoryOptions() {
  return PRICE_CATEGORIES.map((category) => (
    <option key={category} value={category}>
      {t(`billing.categories.${category}`)}
    </option>
  ));
}

export default async function BillingSettingsPage({
  params,
}: PageProps<"/c/[clinicId]/settings/billing">) {
  const { clinicId } = await params;
  const { supabase, member } = await requireClinic(clinicId);
  const canPrices = can.manageClinic(member.roles);
  const canHmos = can.manageHmos(member.roles);

  const [{ data: prices }, { data: hmos }] = await Promise.all([
    supabase
      .from("price_items")
      .select("id, name, category, price_centavos, active")
      .eq("clinic_id", clinicId)
      .is("deleted_at", null)
      .order("category")
      .order("name"),
    supabase
      .from("hmos")
      .select("id, name")
      .eq("clinic_id", clinicId)
      .is("deleted_at", null)
      .order("name"),
  ]);

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-6">
      <PageHeader title={t("billing.pricesLink")} />

      <Card data-testid="price-list">
        <CardHeader>
          <CardTitle>
            <h2>{t("billing.pricesTitle")}</h2>
          </CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <p className="text-sm text-muted-foreground">
            {t("billing.pricesIntro")} {canPrices ? "" : t("billing.pricesReadOnly")}
          </p>
          {(prices ?? []).length === 0 ? (
            <p className="text-sm text-muted-foreground">{t("billing.noPrices")}</p>
          ) : (
            <ul className="flex flex-col divide-y">
              {(prices ?? []).map((item) => (
                <li key={item.id} className="py-4 first:pt-0 last:pb-0">
                  {canPrices ? (
                    <ActionForm
                      action={updatePriceItem}
                      submitLabel="common.save"
                      submitVariant="outline"
                    >
                      <input type="hidden" name="clinicId" value={clinicId} />
                      <input type="hidden" name="priceItemId" value={item.id} />
                      <div className="grid gap-4 sm:grid-cols-3">
                        <Field
                          id={`name-${item.id}`}
                          name="name"
                          label={t("billing.priceName")}
                          defaultValue={item.name}
                          required
                          maxLength={120}
                        />
                        <SelectField
                          id={`category-${item.id}`}
                          name="category"
                          label={t("billing.category")}
                          defaultValue={item.category}
                          required
                        >
                          <CategoryOptions />
                        </SelectField>
                        <Field
                          id={`price-${item.id}`}
                          name="price"
                          label={t("billing.price")}
                          defaultValue={centavosToInput(item.price_centavos)}
                          inputMode="decimal"
                          required
                        />
                      </div>
                      <CheckField
                        name="active"
                        label={t("billing.active")}
                        defaultChecked={item.active}
                      />
                    </ActionForm>
                  ) : (
                    <p className="flex flex-wrap justify-between gap-x-4">
                      <span>
                        <span className="font-medium">{item.name}</span>
                        <span className="text-muted-foreground">
                          {" "}
                          · {t(`billing.categories.${item.category}`)}
                          {item.active ? "" : ` · ${t("billing.inactive")}`}
                        </span>
                      </span>
                      <span>{formatPesos(item.price_centavos)}</span>
                    </p>
                  )}
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>

      {canPrices ? (
        <Card>
          <CardHeader>
            <CardTitle>
              <h2>{t("billing.addPrice")}</h2>
            </CardTitle>
          </CardHeader>
          <CardContent>
            <ActionForm
              resetOnSuccess
              action={addPriceItem}
              submitLabel="billing.addPrice"
            >
              <input type="hidden" name="clinicId" value={clinicId} />
              <div className="grid gap-4 sm:grid-cols-3">
                <Field
                  id="new-name"
                  name="name"
                  label={t("billing.priceName")}
                  required
                  maxLength={120}
                  autoComplete="off"
                />
                <SelectField
                  id="new-category"
                  name="category"
                  label={t("billing.category")}
                  defaultValue="consult"
                  required
                >
                  <CategoryOptions />
                </SelectField>
                <Field
                  id="new-price"
                  name="price"
                  label={t("billing.price")}
                  inputMode="decimal"
                  required
                  autoComplete="off"
                />
              </div>
            </ActionForm>
          </CardContent>
        </Card>
      ) : null}

      <Card data-testid="hmo-list">
        <CardHeader>
          <CardTitle>
            <h2>{t("billing.hmosTitle")}</h2>
          </CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          {(hmos ?? []).length === 0 ? (
            <p className="text-sm text-muted-foreground">{t("billing.noHmos")}</p>
          ) : (
            <ul className="flex flex-col divide-y">
              {(hmos ?? []).map((hmo) => (
                <li
                  key={hmo.id}
                  className="flex flex-wrap items-center justify-between gap-3 py-2"
                >
                  <span className="font-medium">{hmo.name}</span>
                  {canHmos ? (
                    <ActionForm
                      action={removeHmo}
                      submitLabel="billing.removeHmo"
                      submitVariant="outline"
                      className="flex flex-col gap-1"
                    >
                      <input type="hidden" name="clinicId" value={clinicId} />
                      <input type="hidden" name="hmoId" value={hmo.id} />
                    </ActionForm>
                  ) : null}
                </li>
              ))}
            </ul>
          )}
          {canHmos ? (
            <ActionForm
              resetOnSuccess
              action={addHmo}
              submitLabel="billing.addHmo"
              submitVariant="outline"
            >
              <input type="hidden" name="clinicId" value={clinicId} />
              <Field
                id="hmo-name"
                name="name"
                label={t("billing.hmoName")}
                required
                maxLength={120}
                autoComplete="off"
              />
            </ActionForm>
          ) : (
            <p className="text-sm text-muted-foreground">{t("billing.hmosReadOnly")}</p>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
