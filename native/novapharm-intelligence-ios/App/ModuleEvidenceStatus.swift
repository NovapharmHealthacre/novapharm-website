import Foundation
import CoreFoundation

/// Parses metadata, not authentication or source approval. No transport or token storage.
public struct ModuleEvidenceStatus: Equatable, Sendable {
 public let module: String
 public let total: Int64
 public let listed: Int64
 public let truncated: Bool
 public static func decode(_ data:Data, expectedModule:String)->ModuleEvidenceStatus? {
  let known:Set<String>=["medicine-search","medicine-overview","identity","evidence","observed-market","geography","market-structure","forecasts","signals","medicine-tape","supply-intelligence","regulatory-intelligence","pricing-reimbursement","tender-intelligence","portfolio","biotech-intelligence","capital-intelligence","decision-workspace","watchlists","alerts","reports","private-commercial"]
  func exact(_ value:Any?,_ keys:[String])->[String:Any]? {
   guard let dict=value as? [String:Any], Set(dict.keys)==Set(keys) else{return nil}
   return dict
  }
  func bool(_ value:Any?)->Bool? {
   guard let n=value as? NSNumber, CFGetTypeID(n)==CFBooleanGetTypeID() else{return nil}
   return n.boolValue
  }
  func count(_ value:Any?)->Int64? {
   guard let n=value as? NSNumber,CFGetTypeID(n) != CFBooleanGetTypeID() else{return nil}
   let x=n.doubleValue
   guard x.isFinite,x>=0,x<=9007199254740991,x.rounded(.towardZero)==x else{return nil}
   return Int64(x)
  }
  guard data.count<=524288,known.contains(expectedModule),
   let raw=try? JSONSerialization.jsonObject(with:data),
   let d=exact(raw,["contract","module","inventory","evidenceStatus","sourceRightsCertified","tenantEvidenceReturned","productionAccepted","decisionAuthority"]),
   d["contract"] as? String=="npi.module-evidence-status.v1",d["module"] as? String==expectedModule,
   d["evidenceStatus"] as? String=="abstain_pending_independent_source_rights",
   bool(d["sourceRightsCertified"])==false,bool(d["tenantEvidenceReturned"])==false,bool(d["productionAccepted"])==false,bool(d["decisionAuthority"])==false,
   let inv=exact(d["inventory"],["total","listed","truncated","sources"]),
   let total=count(inv["total"]),let listed=count(inv["listed"]),listed<=500,listed<=total,
   let truncated=bool(inv["truncated"]),truncated==(total>listed),
   let rows=inv["sources"] as? [Any],rows.count==Int(listed) else{return nil}
  var seen=Set<String>()
  for rawRow in rows {
   guard let row=exact(rawRow,["sourceId","licenceRecorded","reportedNonSampleRuns","reportedNonSampleRows","citationType","productionRightsCertified"]),
    let id=row["sourceId"] as? String,id.range(of:#"^[A-Za-z0-9][A-Za-z0-9._:-]{2,127}$"#,options:.regularExpression) != nil,
    seen.insert(id).inserted,bool(row["licenceRecorded"]) != nil,count(row["reportedNonSampleRuns"]) != nil,count(row["reportedNonSampleRows"]) != nil,
    row["citationType"] as? String=="registry-metadata-only",bool(row["productionRightsCertified"])==false else{return nil}
  }
  return .init(module:expectedModule,total:total,listed:listed,truncated:truncated)
 }
}
