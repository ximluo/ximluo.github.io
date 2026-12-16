/* What every page does: copy the address from Email, fetch likely next pages early, count visits. */
import { startAnalytics } from "./analytics"
import { copyEmailOnClick } from "./copy-email"
import { prefetchPages } from "./prefetch"

copyEmailOnClick()
prefetchPages()
startAnalytics()
