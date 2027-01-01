export const getTags = (value) =>
    Array.isArray(value) ? [...new Set(value.filter((tag) => typeof tag === 'string' && tag.trim()))] : [];

// Tag menus longer than this get a search field
export const TAG_SEARCH_MIN = 10
