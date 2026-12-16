import { useCallback, useEffect, useRef, useState } from "react";
import type { Material, MaterialDraft, MaterialKind } from "../../../shared/contracts/materials";
import { materialDraft } from "../../../shared/contracts/materials";
import { HttpError } from "../../../shared/http-error";
import { defaultMaterialTextColor } from "../../../shared/material-color";
import { useUpload } from "../../media";
import { sellerSessionHeaders } from "../../seller";
import { useMaterialCommand } from "../command";
import { emptyMaterial } from "../model";
import {
  type MaterialProduct,
  materialRequest,
  type Preview,
  previewMaterial,
  useMaterialLinks,
  useMaterialProducts,
  useSellerHome,
} from "../seller-api";
import { useMaterialErrors } from "./useMaterialErrors";

export function useMaterialEditor({
  store,
  account,
  kind,
  initial,
  onSaved,
  collectionId,
}: {
  store: string;
  account: string;
  kind: MaterialKind;
  initial?: Material;
  onSaved: (m: Material) => void;
  collectionId?: string;
}) {
  const [autoColor, setAutoColor] = useState(defaultMaterialTextColor);
  const [colorInvalid, setColorInvalid] = useState(false);
  const original = useRef(
    materialDraft.parse(
      initial ?? { ...emptyMaterial(), ...(collectionId && { action: "collection", targetId: collectionId }) },
    ),
  );
  const [draft, setDraft] = useState<MaterialDraft>(original.current);
  const [photo, setPhoto] = useState(initial?.photo ?? null);
  const [targetName, setTargetName] = useState(initial?.targetName ?? "");
  const [targetReason, setTargetReason] = useState("");
  const [fits, setFits] = useState(true),
    [modal, setModal] = useState("");
  const [preview, setPreview] = useState<Preview>(),
    [previewing, setPreviewing] = useState(false);
  const [copyLink, setCopyLink] = useState("");
  const [leave, setLeave] = useState<() => void>();
  const [confirm, setConfirm] = useState<"hide" | "delete">();
  const command = useMaterialCommand<Material | { ok: boolean }>(store, account);
  const { error, setError, field, setField, invalid, report, accessLost, deny } = useMaterialErrors(command.error);
  const products = useMaterialProducts(store, draft.products);
  const links = useMaterialLinks(store, initial?.id);
  const home = useSellerHome(store, kind === "banners");
  const bannerCount = (home.data?.banners.filter((b) => b.id !== initial?.id).length ?? 0) + 1;
  const upload = useUpload(true, { store, headers: sellerSessionHeaders() });
  const uploading = useRef<{ file: File; key: string; controller: AbortController } | undefined>(undefined);
  const pendingTarget = useRef<string | undefined>(undefined);
  const dirty = JSON.stringify(draft) !== JSON.stringify(original.current);
  const busy = command.locked || upload.isPending || previewing;
  const autoPhoto =
    draft.products.flatMap((id) => products.data?.filter((p) => p.id === id && p.available && p.image) ?? [])[0]
      ?.image ?? null;
  const displayedPhoto = draft.photoId ? photo : kind === "collections" ? autoPhoto : null;
  function patch(input: Partial<MaterialDraft>) {
    setError("");
    setField(undefined);
    command.reset();
    setDraft((d) => ({ ...d, ...input }));
  }
  useEffect(() => () => uploading.current?.controller.abort(), []);
  async function selectProduct(id: string) {
    setModal("");
    pendingTarget.current = id;
    try {
      const list = await materialRequest<MaterialProduct[]>(store, `/products?ids=${encodeURIComponent(id)}`);
      const p = list[0];
      if (!p || pendingTarget.current !== id) return;
      chooseTarget({
        id: p.id,
        title: p.name,
        photoId: p.photoId,
        photo: p.image,
        status: p.available ? "Показывается" : "Не показывается: товар нельзя купить",
      });
    } catch (e) {
      report(e);
    }
  }
  const chooseTarget = useCallback(
    (target: Pick<Material, "id" | "title" | "photoId" | "photo" | "status"> & { resolvedPhotoId?: string | null }) => {
      setTargetName(target.title);
      setTargetReason(target.status === "Показывается" ? "" : target.status);
      const id = target.photoId ?? target.resolvedPhotoId;
      setDraft((d) => ({
        ...d,
        targetId: target.id,
        title: d.title || target.title,
        ...(!d.photoId && id && target.photo && { photoId: id, photoOrigin: "product" as const }),
      }));
      if (!draft.photoId && target.photo) setPhoto(target.photo);
      setModal("");
    },
    [draft.photoId],
  );
  const initialized = useRef(false);
  useEffect(() => {
    if (!collectionId || initialized.current) return;
    initialized.current = true;
    void materialRequest<Material>(store, `/collections/${encodeURIComponent(collectionId)}`)
      .then(chooseTarget)
      .catch(report);
  }, [collectionId, store, chooseTarget, report]);
  function uploadFile(file?: File) {
    if (file) {
      uploading.current?.controller.abort();
      uploading.current = { file, key: crypto.randomUUID(), controller: new AbortController() };
    }
    const attempt = uploading.current;
    if (!attempt) return;
    upload.mutate(
      { ...attempt, purpose: "product", signal: attempt.controller.signal, onProgress: () => {}, onPrepared: () => {} },
      {
        onSuccess: (result) => {
          if (!result.image) return;
          setPhoto(result.image);
          patch({ photoId: result.id, photoOrigin: "upload", bannerView: "full", crop: { x: 0.5, y: 0.5, scale: 1 } });
        },
      },
    );
  }
  function save(publish: boolean) {
    setError("");
    const checked = materialDraft.safeParse(draft);
    if (!checked.success) {
      invalid(checked.error.issues[0]?.message ?? "Проверьте поля", String(checked.error.issues[0]?.path[0] ?? ""));
      return;
    }
    if (publish && !fits && draft.bannerView !== "image") {
      invalid("Текст не помещается — сократите", "title");
      return;
    }
    command.mutate(
      {
        path: `/${kind}${initial ? `/${initial.id}` : ""}`,
        input: { ...draft, expectedVersion: initial?.version, publish },
      },
      {
        onSuccess: (m) => {
          if ("id" in m) onSaved(m);
        },
      },
    );
  }
  async function openPreview() {
    setError("");
    setPreviewing(true);
    try {
      setPreview(await previewMaterial(store, kind, draft, initial?.id));
    } catch (e) {
      report(e);
    } finally {
      setPreviewing(false);
    }
  }
  function change(remove: boolean) {
    if (!initial) return;
    command.mutate(
      {
        path: `/${kind}/${initial.id}/${remove ? "delete" : "hide"}`,
        input: { expectedVersion: initial.version, linksVersion: links.data?.linksVersion },
      },
      {
        onSuccess: () => onSaved(initial),
        onError: () => {
          void links.refetch();
          setConfirm(remove ? "delete" : "hide");
        },
      },
    );
  }
  function requestChange(action: "hide" | "delete") {
    if (action === "delete" || (kind === "collections" && links.data?.links.length)) setConfirm(action);
    else change(false);
  }
  async function copy(url: string) {
    try {
      await navigator.clipboard.writeText(url);
      setError("Ссылка скопирована");
    } catch {
      setCopyLink(url);
    }
  }
  const commandError = command.error;
  const denied =
    accessLost ||
    (commandError instanceof HttpError && (commandError.status === 401 || commandError.status === 403)) ||
    (products.error instanceof HttpError && [401, 403].includes(products.error.status));
  const message = error || commandError?.message;
  return {
    autoColor,
    setAutoColor,
    colorInvalid,
    setColorInvalid,
    draft,
    patch,
    photo: displayedPhoto,
    products,
    targetName,
    targetReason,
    setTargetName,
    setTargetReason,
    error: message,
    field,
    bannerCount,
    deny,
    setError,
    fits,
    setFits,
    modal,
    setModal,
    preview,
    setPreview,
    previewing,
    openPreview,
    busy,
    dirty,
    command,
    upload,
    uploadFile,
    selectProduct,
    chooseTarget,
    save,
    denied,
    leave,
    setLeave,
    confirm,
    setConfirm,
    requestChange,
    change,
    links,
    copy,
    copyLink,
    setCopyLink,
  };
}
