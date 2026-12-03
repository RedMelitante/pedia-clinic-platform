import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { t } from "@/lib/i18n";

export default function HomePage() {
  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-6">
      <h1 className="text-2xl font-semibold tracking-tight">{t("home.title")}</h1>
      <Card>
        <CardHeader>
          <CardTitle>{t("home.foundationTitle")}</CardTitle>
        </CardHeader>
        <CardContent>
          <p className="text-muted-foreground">{t("home.foundationBody")}</p>
        </CardContent>
      </Card>
    </div>
  );
}
