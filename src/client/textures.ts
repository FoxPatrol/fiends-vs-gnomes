const urls = import.meta.glob<string>('./textures/*.png', { query: '?url', import: 'default', eager: true })
// The URL of a picture in src/client/textures/, by file name.
export const textureUrl = (name: string) => urls['./textures/' + name]
