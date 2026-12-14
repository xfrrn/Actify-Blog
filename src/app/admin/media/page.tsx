import { requireAdminPage } from "@/lib/admin-page";
import { MediaLibrary } from "@/components/admin/media-library";
export default async function MediaPage() {
  await requireAdminPage();
  return (
    <div className="admin-page">
      <h1 className="admin-title">图片素材</h1>
      <p className="admin-muted mb-8 mt-2">
        仅可删除未引用的图片。草稿、回收站、历史版本、预约发布和网站设置中的图片也会受到保护。
      </p>
      <MediaLibrary />
    </div>
  );
}
