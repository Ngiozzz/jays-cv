// While Bulk post loads: the page's shape in grey, so it doesn't jump when the jobs arrive
export default function BulkPostLoading() {
  return (
    <div className="bulk-loading" aria-busy="true" aria-label="Loading Bulk post">
      <span className="sk" style={{ width: 180, height: 32 }} />
      <span className="sk" style={{ width: 320, height: 16, marginTop: 10 }} />
      <span className="sk" style={{ height: 88, marginTop: 32, borderRadius: 14 }} />
      <span className="sk" style={{ width: 220, height: 24, marginTop: 40 }} />
      <div className="panel bulk-loading-rows">
        {[0, 1, 2, 3].map((row) => (
          <div key={row} className="bulk-loading-row">
            <span className="sk" style={{ width: 64, height: 80 }} />
            <span className="bulk-loading-lines">
              <span className="sk" style={{ width: "55%", height: 14 }} />
              <span className="sk" style={{ width: "35%", height: 12 }} />
            </span>
            <span className="sk" style={{ width: 120, height: 14 }} />
            <span className="sk" style={{ width: 140, height: 14 }} />
          </div>
        ))}
      </div>
    </div>
  );
}
