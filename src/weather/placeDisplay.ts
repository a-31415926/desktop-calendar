/** 地点角色与名称的展示约定：角色只由外侧徽标呈现一次，下拉选项只写地点名。 */
export interface PlaceLabel {
  name: string;
  role?: string | null;
}

export interface PlaceDisplay {
  /** 外侧角色徽标文本；未填写时为空字符串，不渲染徽标。 */
  role: string;
  /** 地点名称（下拉收起态与选项文本）。 */
  name: string;
  /** 角色 + 地名的完整一行文本，仅供无障碍标签/悬停提示使用。 */
  full: string;
}

export function placeDisplay(place: PlaceLabel | null | undefined): PlaceDisplay {
  const name = place?.name ?? '地点';
  const role = place?.role?.trim() ?? '';
  return { role, name, full: role ? `${role} ${name}` : name };
}

/** 下拉 <option> 的文本：只显示地点名，避免与外侧角色徽标重复。 */
export function placeOptionLabel(place: PlaceLabel | null | undefined): string {
  return place?.name ?? '地点';
}
