import { existsSync } from "node:fs";
import { rm, utimes, writeFile, mkdir } from "node:fs/promises";
import path from "node:path";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import { db } from "@/lib/db";
import { createUser, resetDb } from "./helpers/db";

const mocks = vi.hoisted(() => ({ viewer: null as unknown }));

vi.mock("@/lib/auth/guards", () => ({
  getCurrentUser: async () => mocks.viewer,
  isAdmin: (user: { role?: string } | null) => user?.role === "ADMIN",
}));
vi.mock("next/cache", () => ({ revalidatePath: () => undefined }));
vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw new Error(`NEXT_REDIRECT:${url}`);
  },
}));

import { GET } from "@/app/api/project-images/[file]/route";
import { removeProjectImageAction } from "@/lib/moderation/actions";
import { createProjectAction, deleteProjectAction, updateProjectAction } from "@/lib/projects/actions";
import { listProjects } from "@/lib/projects/queries";
import { MAX_PENDING_IMAGES, purgeProjectImages, uploadPendingImage } from "@/lib/project-images/service";
import { ProjectImageError, projectImageDir, writeProjectImageFile } from "@/lib/project-images/storage";

type User = Awaited<ReturnType<typeof createUser>>;

// 1x1 PNG.
const PNG = Uint8Array.from(
  Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==", "base64"),
);

function payload(images: Array<{ id: string; alt?: string }>) {
  return {
    title: "Akıllı sera sulama sistemi",
    summary: "Toprak nemini ölçen ve sulamayı otomatik yöneten düşük maliyetli bir prototip.",
    description:
      "Bu projede toprak nemini ölçen sensörler ve sulama vanasını yöneten bir mikrodenetleyici kullanacağız. Ekip arkadaşlarından destek bekliyoruz.",
    category: "DONANIM",
    stage: "PROTOTIP",
    workMode: "UZAKTAN",
    city: null,
    tags: [],
    images: images.map((image) => ({ alt: "", ...image })),
    roles: [{ title: "Gömülü yazılım", disciplineGroup: "elektronik", slots: 1, description: "" }],
  };
}

function formWith(value: unknown): FormData {
  const formData = new FormData();
  formData.set("payload", JSON.stringify(value));
  return formData;
}

/** Eylem başarıda yönlendirir (istisna fırlatır); proje kimliğini yönlendirme adresinden okur. */
async function createProject(owner: User, images: Array<{ id: string; alt?: string }>): Promise<string> {
  mocks.viewer = owner;
  try {
    const result = await createProjectAction(null, formWith(payload(images)));
    throw new Error(`yönlendirme bekleniyordu: ${JSON.stringify(result)}`);
  } catch (error) {
    const match = /NEXT_REDIRECT:\/projeler\/([^?]+)/.exec((error as Error).message);
    if (!match) throw error;
    return match[1];
  }
}

async function fileOf(imageId: string): Promise<string> {
  return (await db.projectImage.findUniqueOrThrow({ where: { id: imageId } })).fileName;
}

async function fetchImage(fileName: string, viewer: User | null): Promise<Response> {
  mocks.viewer = viewer;
  return GET(new Request(`http://localhost/api/project-images/${fileName}`), { params: Promise.resolve({ file: fileName }) });
}

const onDisk = (fileName: string) => existsSync(path.join(projectImageDir(), fileName));

describe("proje içerik görselleri", () => {
  beforeEach(async () => {
    await resetDb();
    await rm(projectImageDir(), { recursive: true, force: true });
  });

  afterAll(async () => {
    await rm(projectImageDir(), { recursive: true, force: true });
  });

  it("yalnız JPEG, PNG ve WebP kabul edilir; dosya adı tahmin edilemez", async () => {
    await expect(writeProjectImageFile(new TextEncoder().encode("GIF89a........"))).rejects.toBeInstanceOf(ProjectImageError);
    await expect(writeProjectImageFile(new Uint8Array())).rejects.toBeInstanceOf(ProjectImageError);
    const name = await writeProjectImageFile(PNG);
    expect(name).toMatch(/^[a-f0-9]{24}\.png$/);
    expect(onDisk(name)).toBe(true);
  });

  it("kaydedilmemiş görseli yalnız yükleyen görür", async () => {
    const owner = await createUser();
    const other = await createUser();
    const image = await uploadPendingImage(owner.id, PNG);
    const fileName = await fileOf(image.id);

    const own = await fetchImage(fileName, owner);
    expect(own.status).toBe(200);
    expect(own.headers.get("Cache-Control")).toBe("private, no-store");
    expect((await fetchImage(fileName, other)).status).toBe(404);
    expect((await fetchImage(fileName, null)).status).toBe(404);
  });

  it("form kaydında görseller sırayla bağlanır; ilk görsel kartta kapak olur ve herkese açılır", async () => {
    const owner = await createUser();
    const first = await uploadPendingImage(owner.id, PNG);
    const second = await uploadPendingImage(owner.id, PNG);

    const projectId = await createProject(owner, [{ id: second.id, alt: "Prototipin fotoğrafı" }, { id: first.id }]);

    const rows = await db.projectImage.findMany({ where: { projectId }, orderBy: { position: "asc" } });
    expect(rows.map((row) => [row.id, row.position, row.alt])).toEqual([
      [second.id, 0, "Prototipin fotoğrafı"],
      [first.id, 1, ""],
    ]);

    const list = await listProjects({ ownerOrMemberId: owner.id });
    expect(list.items.find((item) => item.id === projectId)?.cover?.id).toBe(second.id);

    const response = await fetchImage(rows[0].fileName, null);
    expect(response.status).toBe(200);
    expect(response.headers.get("Content-Type")).toBe("image/png");
  });

  it("başkasının görseli projeye eklenemez ve proje oluşmaz", async () => {
    const owner = await createUser();
    const stranger = await createUser();
    const foreign = await uploadPendingImage(stranger.id, PNG);

    mocks.viewer = owner;
    const result = await createProjectAction(null, formWith(payload([{ id: foreign.id }])));
    expect(result.ok).toBe(false);
    expect(await db.project.count()).toBe(0);
    expect((await db.projectImage.findUniqueOrThrow({ where: { id: foreign.id } })).projectId).toBeNull();
  });

  it("düzenlemede çıkarılan görselin satırı ve dosyası silinir, sıra değişir", async () => {
    const owner = await createUser();
    const a = await uploadPendingImage(owner.id, PNG);
    const b = await uploadPendingImage(owner.id, PNG);
    const projectId = await createProject(owner, [{ id: a.id }, { id: b.id }]);
    const aFile = await fileOf(a.id);
    const c = await uploadPendingImage(owner.id, PNG);

    mocks.viewer = owner;
    await expect(updateProjectAction(projectId, null, formWith(payload([{ id: c.id }, { id: b.id }])))).rejects.toThrow(
      `NEXT_REDIRECT:/projeler/${projectId}`,
    );

    const rows = await db.projectImage.findMany({ where: { projectId }, orderBy: { position: "asc" } });
    expect(rows.map((row) => row.id)).toEqual([c.id, b.id]);
    expect(await db.projectImage.findUnique({ where: { id: a.id } })).toBeNull();
    expect(onDisk(aFile)).toBe(false);
  });

  it("proje silinince görsel dosyaları da silinir", async () => {
    const owner = await createUser();
    const image = await uploadPendingImage(owner.id, PNG);
    const projectId = await createProject(owner, [{ id: image.id }]);
    const fileName = await fileOf(image.id);

    mocks.viewer = owner;
    await expect(deleteProjectAction(projectId)).rejects.toThrow("NEXT_REDIRECT");
    expect(await db.projectImage.count()).toBe(0);
    expect(onDisk(fileName)).toBe(false);
  });

  it("editör tek bir görseli kaldırabilir; kalan görsel kapak olur", async () => {
    const owner = await createUser();
    const editor = await createUser({ role: "ADMIN", verificationStatus: "UNVERIFIED" });
    const a = await uploadPendingImage(owner.id, PNG);
    const b = await uploadPendingImage(owner.id, PNG);
    const projectId = await createProject(owner, [{ id: a.id }, { id: b.id }]);
    const aFile = await fileOf(a.id);

    mocks.viewer = owner;
    expect((await removeProjectImageAction(a.id)).ok).toBe(false);

    mocks.viewer = editor;
    expect((await removeProjectImageAction(a.id)).ok).toBe(true);
    const rest = await db.projectImage.findMany({ where: { projectId } });
    expect(rest.map((row) => [row.id, row.position])).toEqual([[b.id, 0]]);
    expect(onDisk(aFile)).toBe(false);
    expect(await db.adminAuditLog.count({ where: { action: "DELETE_PROJECT_IMAGE" } })).toBe(1);
  });

  it("kaydedilmemiş görsel sayısı sınırlıdır", async () => {
    const owner = await createUser();
    for (let i = 0; i < MAX_PENDING_IMAGES; i += 1) await uploadPendingImage(owner.id, PNG);
    await expect(uploadPendingImage(owner.id, PNG)).rejects.toBeInstanceOf(ProjectImageError);
  });

  it("temizlik 24 saatten eski kaydedilmemiş görselleri ve sahipsiz dosyaları siler", async () => {
    const owner = await createUser();
    const stale = await uploadPendingImage(owner.id, PNG);
    const fresh = await uploadPendingImage(owner.id, PNG);
    const staleFile = await fileOf(stale.id);
    await db.projectImage.update({ where: { id: stale.id }, data: { createdAt: new Date(Date.now() - 25 * 3600_000) } });

    await mkdir(projectImageDir(), { recursive: true });
    const orphan = path.join(projectImageDir(), `${"ab".repeat(12)}.png`);
    await writeFile(orphan, PNG);
    const old = new Date(Date.now() - 2 * 3600_000);
    await utimes(orphan, old, old);

    expect(await purgeProjectImages()).toBe(2);
    expect(await db.projectImage.findUnique({ where: { id: stale.id } })).toBeNull();
    expect(onDisk(staleFile)).toBe(false);
    expect(existsSync(orphan)).toBe(false);
    expect(await db.projectImage.findUnique({ where: { id: fresh.id } })).not.toBeNull();
  });
});
