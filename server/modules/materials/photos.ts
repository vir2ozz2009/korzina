import { mediaJsonSql } from "../catalog/queries";
// Material photo adaptation is not added to the hot product-list document.
export const materialPhotoJsonSql = `json_set(${mediaJsonSql},'$.materialProfile',json(m.material_profile))`;
