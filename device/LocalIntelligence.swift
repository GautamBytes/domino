import Foundation
import FoundationModels

@Generable
struct ProcessPlan: Codable {
    @Guide(description: "Name the facility in up to four words. Example: Book bindery")
    var facility: String
    @Guide(description: "Ordered work steps from receiving an order to dispatch. Each item is a distinct two-word station name like Cut paper, Fold sheets, Bind, Inspect, Dispatch. No numbers, company names or alternatives.", .count(4...6))
    var steps: [String]
    @Guide(description: "Three distinct products a customer could order here. Short nouns only.", .count(3))
    var products: [String]
}

@Generable
enum Goal: String, Codable {
    case profit, onTime, fastest, cheapest
}

@Generable
struct Constraints: Codable {
    @Guide(description: "Goal. Use onTime for hitting deadlines, fastest for speed, cheapest for cost minimization, profit for profit or general advice.")
    var goal: Goal
    @Guide(description: "True only if the question prohibits adding employees.")
    var noHire: Bool
    @Guide(description: "True only when additional equipment is disallowed.")
    var noEquipment: Bool
    @Guide(description: "True if pickup time cannot be delayed.")
    var keepCutoff: Bool
    @Guide(description: "True if the user asks why a problem happened.")
    var diagnosis: Bool
}

@main struct LocalIntelligence {
    static func write<T: Encodable>(_ value:T) throws {
        FileHandle.standardOutput.write(try JSONEncoder().encode(value))
    }
    static func main() async {
        do {
            guard SystemLanguageModel.default.isAvailable else {throw DeviceError.unavailable}
            let task = CommandLine.arguments.last
            if task == "status" {try write(["available":true]); return}
            let input = FileHandle.standardInput.readDataToEndOfFile()
            guard let prompt = String(data: input, encoding:.utf8), prompt.count <= 600 else {throw DeviceError.unavailable}
            let options = GenerationOptions(sampling:.greedy)
            if task == "workflow" {
                let session = LanguageModelSession(instructions: "Model a real production process for this business. Generate distinct work stations in operational order. Respect steps the operator gives you. End with the delivery or handover step. Never include customer or employee names.")
                let answer = try await session.respond(to:prompt, generating:ProcessPlan.self, options:options)
                try write(answer.content)
            } else if task == "intent" {
                let session = LanguageModelSession(instructions:"Identify the operator's goal and constraints for a shift simulation. Do not predict results or recommend a plan.")
                let answer = try await session.respond(to:prompt, generating:Constraints.self, options:options)
                try write(answer.content)
            } else {throw DeviceError.unavailable}
        } catch {exit(1)}
    }
    enum DeviceError:Error {case unavailable}
}
