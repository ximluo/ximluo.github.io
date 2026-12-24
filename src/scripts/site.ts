/* What every page does: copy the address from Email, fetch likely next pages early, count visits. */
import { startAnalytics } from "./analytics"
import { copyEmailOnClick } from "./copy-email"
import { edgeColours } from "./edges"
import { prefetchPages } from "./prefetch"
import { plantOnClick } from "./sprout"

copyEmailOnClick()
prefetchPages()
plantOnClick()
startAnalytics()
edgeColours()
