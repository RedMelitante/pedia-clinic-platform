"use client";

import { CircleUserRound } from "lucide-react";
import Link from "next/link";

import { signOut } from "@/app/actions/auth";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { t } from "@/lib/i18n";

type Props = {
  displayName?: string;
  clinics?: { clinicId: string; clinicName: string }[];
};

const itemClass = "min-h-11 cursor-pointer";

/** Account and clinic switcher menu shown in every signed-in layout. */
export function AccountMenu({ displayName, clinics = [] }: Props) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon" aria-label={t("nav.account")}>
          <CircleUserRound aria-hidden className="size-6" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-64">
        {displayName ? <DropdownMenuLabel>{displayName}</DropdownMenuLabel> : null}
        {clinics.length > 0 ? (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuLabel className="text-xs font-normal text-muted-foreground">
              {t("nav.switchClinic")}
            </DropdownMenuLabel>
            {clinics.map((clinic) => (
              <DropdownMenuItem key={clinic.clinicId} asChild className={itemClass}>
                <Link href={`/c/${clinic.clinicId}`}>{clinic.clinicName}</Link>
              </DropdownMenuItem>
            ))}
          </>
        ) : null}
        <DropdownMenuItem asChild className={itemClass}>
          <Link href="/clinics">{t("nav.allClinics")}</Link>
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem asChild className={itemClass}>
          <Link href="/account/profile">{t("nav.doctorProfile")}</Link>
        </DropdownMenuItem>
        <DropdownMenuItem asChild className={itemClass}>
          <Link href="/account/mfa">{t("nav.twoStep")}</Link>
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem className={itemClass} onSelect={() => void signOut()}>
          {t("nav.signOut")}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
