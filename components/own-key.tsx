"use client";

import { KeyRound } from "lucide-react";
import { useState, useSyncExternalStore, type FormEvent } from "react";
import { useLocale } from "@/components/providers";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  forgetOwnKey,
  getOwnKey,
  getServerOwnKey,
  saveOwnKey,
  subscribeOwnKey,
} from "@/lib/own-key";
import { cleanKey, isKey, recogniseKey, SERVICES } from "@/lib/providers";

export function useOwnKey() {
  return useSyncExternalStore(subscribeOwnKey, getOwnKey, getServerOwnKey);
}

export function OwnKeyButton() {
  const { t } = useLocale();
  const own = useOwnKey();
  const [open, setOpen] = useState(false);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger
        render={
          <Button variant="outline" className="max-sm:size-11 max-sm:px-0" />
        }
      >
        <KeyRound className="icon" strokeWidth={1.5} aria-hidden="true" />
        <span className="max-sm:sr-only">
          {own ? t.keyOf.replace("{service}", own.service) : t.keyButton}
        </span>
      </DialogTrigger>
      <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{t.keyTitle}</DialogTitle>
          <DialogDescription>{t.keyIntro}</DialogDescription>
        </DialogHeader>
        <KeyForm onDone={() => setOpen(false)} />
      </DialogContent>
    </Dialog>
  );
}

/** Drawn when the window opens, so a key that was typed and not saved does not stay behind. */
function KeyForm({ onDone }: { onDone: () => void }) {
  const { t } = useLocale();
  const own = useOwnKey();
  const [typed, setTyped] = useState("");
  const [picked, setPicked] = useState("");
  const [remember, setRemember] = useState(false);
  const [error, setError] = useState("");

  const key = cleanKey(typed);
  const recognised = recogniseKey(key);
  const service = recognised ?? picked;

  function submit(event: FormEvent) {
    event.preventDefault();
    if (!isKey(key)) return setError(t.keyInvalid);
    if (!service) return setError(t.keyPickService);
    try {
      saveOwnKey({ key, service }, remember);
      onDone();
    } catch {
      setError(t.keyNotKept);
    }
  }

  return (
    <form onSubmit={submit} className="grid min-w-0 gap-4" autoComplete="off">
      {own ? (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="font-semibold">
            {t.keyActive.replace("{service}", own.service)} …{own.key.slice(-4)}
          </p>
          <Button type="button" variant="outline" onClick={forgetOwnKey}>
            {t.keyForget}
          </Button>
        </div>
      ) : null}

      <div className="grid gap-2">
        <Label htmlFor="own-key">{own ? t.keyReplace : t.keyField}</Label>
        <Input
          id="own-key"
          type="password"
          autoComplete="off"
          autoCapitalize="none"
          spellCheck={false}
          value={typed}
          aria-describedby="own-key-service"
          onChange={(event) => {
            setTyped(event.target.value);
            setError("");
          }}
        />
        <p id="own-key-service" aria-live="polite" className="text-muted-foreground">
          {recognised
            ? t.keyRecognised.replace("{service}", recognised)
            : isKey(key)
              ? t.keyUnknown
              : ""}
        </p>
        {isKey(key) && !recognised ? (
          <Select
            value={picked || null}
            onValueChange={(value) => {
              setPicked(typeof value === "string" ? value : "");
              setError("");
            }}
          >
            <SelectTrigger className="w-full" aria-label={t.keyService}>
              <SelectValue placeholder={t.keyService} />
            </SelectTrigger>
            <SelectContent>
              {SERVICES.map((label) => (
                <SelectItem key={label} value={label}>
                  {label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        ) : null}
      </div>

      <div className="grid gap-1">
        <Label htmlFor="own-key-remember" className="min-h-8">
          <Checkbox
            id="own-key-remember"
            checked={remember}
            onCheckedChange={(checked) => setRemember(checked === true)}
          />
          {t.keyRemember}
        </Label>
        <p className="text-muted-foreground">{t.keyRememberNote}</p>
      </div>

      <p className="text-muted-foreground">{t.keyPrivacy}</p>

      {error ? (
        <p role="alert" className="font-medium text-destructive">
          {error}
        </p>
      ) : null}

      <DialogFooter>
        <Button type="button" variant="outline" onClick={onDone}>
          {t.close}
        </Button>
        <Button type="submit">{t.keySave}</Button>
      </DialogFooter>
    </form>
  );
}
