export { saveFile, closeTab } from './actions'
import { setState } from './store'
export const setActive = (path: string) => setState({ active: path })
