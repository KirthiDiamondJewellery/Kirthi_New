/** The remark about a request in the list of requests, and nothing where there is none: the usual words for an empty field would read “No May not be from a person”. */
export const Remark = ({ cellData }: { cellData?: string | null }) => cellData || null
export default Remark
