import networkx as nx


def build_memory_graph(profile, patient, records, readings):
    graph = nx.Graph()
    patient_node = patient.id
    graph.add_node(patient_node, label=patient.name, type="patient", source=f"Patient profile · {profile.patient_code}", summary="Patient profile for linked medical memory records.")

    for record in records:
        node_id = f"record:{record.id}"
        graph.add_node(node_id, label=record.title, type="report", source=record.source, date=record.recorded_at.isoformat(), summary="Uploaded source record; extracted details should be verified against the original.")
        graph.add_edge(patient_node, node_id, relation="has_source_record")
        entities = record.entities or {}
        for field, entity_type in (("diagnoses", "diagnosis"), ("medicines", "medication"), ("allergies", "allergy")):
            for value in entities.get(field, [])[:20]:
                entity_id = f"{entity_type}:{str(value).lower()}"
                graph.add_node(entity_id, label=str(value), type=entity_type, source=f"{record.id} · {record.source}", date=record.recorded_at.isoformat(), summary="Entity extracted from a source document; confirm against original text.")
                graph.add_edge(node_id, entity_id, relation="mentions")

    for category, values in (("allergy", profile.allergies or []), ("medication", profile.medications or []), ("diagnosis", profile.conditions or [])):
        for value in values:
            entity_id = f"{category}:{str(value).lower()}"
            graph.add_node(entity_id, label=str(value), type=category, source="Patient profile", summary="Patient-provided profile item; not independently verified.")
            graph.add_edge(patient_node, entity_id, relation="profile_item")

    if readings:
        latest_by_metric = {}
        for reading in sorted(readings, key=lambda row: row.recorded_at):
            latest_by_metric[reading.metric] = reading
        for metric, reading in latest_by_metric.items():
            node_id = f"measurement:{metric}"
            graph.add_node(node_id, label=metric.replace("_", " ").title(), type="measurement", source=reading.source, date=reading.recorded_at.isoformat(), summary=f"Latest stored value: {reading.value} {reading.unit}; simulated={reading.is_simulated}.")
            graph.add_edge(patient_node, node_id, relation="has_measurement")

    nodes = []
    for node_id, attrs in graph.nodes(data=True):
        nodes.append({"id": node_id, **attrs})
    edges = [{"source": source, "target": target, **attrs} for source, target, attrs in graph.edges(data=True)]
    return {"nodes": nodes, "edges": edges, "node_count": graph.number_of_nodes(), "edge_count": graph.number_of_edges(), "is_synthetic": all(bool(row.is_simulated) for row in readings) if readings else False}
